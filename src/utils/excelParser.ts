import * as XLSX from 'xlsx';
import type { ReportSettings, StudentAttendanceRow } from '../types';
import { formatDisplayDate } from './pdfGenerator';

export interface ParsedExcelStudent {
  rollNo: string;
  name: string;
  branch: string;
  patBatch: string;
  batch: string;
}

export interface ParsedExcelResult {
  sheetNames: string[];
  selectedSheet: string;
  students: ParsedExcelStudent[];
  batchCounts: Record<string, number>;
}

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export async function parseStudentsWorkbook(file: File, preferredSheet?: string): Promise<ParsedExcelResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetNames = wb.SheetNames;
  const selectedSheet = preferredSheet && sheetNames.includes(preferredSheet) ? preferredSheet : sheetNames[0];
  const ws = wb.Sheets[selectedSheet];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  // Locate header row containing "rollno" and "name"
  let headerIdx = -1;
  let colMap = { rollNo: -1, name: -1, branch: -1, patBatch: -1, batch: -1 };

  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const row = rows[i] || [];
    const normalized = row.map(normalizeHeader);
    const rollIdx = normalized.findIndex((h) => h === 'rollno' || h === 'rollnumber' || h === 'htno');
    const nameIdx = normalized.findIndex((h) => h.includes('nameofthestudent') || h === 'studentname' || h === 'name');
    if (rollIdx !== -1 && nameIdx !== -1) {
      headerIdx = i;
      const branchIdx = normalized.findIndex((h) => h === 'branch' || h === 'dept' || h === 'department');
      const patIdx = normalized.findIndex(
        (h) => h === 'patbatch' || h === 'skillbatch' || h === 'pat' || h === 'skill'
      );
      const batchIdx = normalized.findIndex((h) => h === 'batch' || h === 'batchno' || h === 'section');
      colMap = { rollNo: rollIdx, name: nameIdx, branch: branchIdx, patBatch: patIdx, batch: batchIdx };
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error('Could not find a header row with "Roll No" and "Name of the Student" columns.');
  }

  const students: ParsedExcelStudent[] = [];
  const batchCounts: Record<string, number> = {};

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const rollNo = String(row[colMap.rollNo] ?? '').trim().toUpperCase();
    const name = String(row[colMap.name] ?? '').trim().replace(/\s+/g, ' ');
    if (!rollNo || !name) continue;
    if (rollNo === 'ROLL NO' || name.toUpperCase().includes('DEAN-AIEC')) continue;

    const branch = colMap.branch !== -1 ? String(row[colMap.branch] ?? '').trim() || 'CSE' : 'CSE';
    const patBatch = colMap.patBatch !== -1 ? String(row[colMap.patBatch] ?? '').trim().toUpperCase() || '-' : '-';
    const batch =
      colMap.batch !== -1
        ? String(row[colMap.batch] ?? '').trim().toUpperCase()
        : selectedSheet.toUpperCase();
    if (!batch) continue;

    batchCounts[batch] = (batchCounts[batch] || 0) + 1;
    students.push({ rollNo, name, branch, patBatch, batch });
  }

  return { sheetNames, selectedSheet, students, batchCounts };
}

export function exportAttendanceExcel(params: {
  batch: string;
  date: string;
  sessionSlot: 'FN' | 'AN';
  students: StudentAttendanceRow[];
  settings: ReportSettings;
  mode?: 'all' | 'present' | 'absent';
}): void {
  const { batch, date, sessionSlot, students, settings, mode = 'all' } = params;
  const filtered =
    mode === 'present'
      ? students.filter((s) => s.status === 'P')
      : mode === 'absent'
        ? students.filter((s) => s.status === 'A')
        : students;

  const aoa: unknown[][] = [
    [settings.institutionName],
    [settings.institutionSubtitle],
    [settings.institutionAddress],
    [settings.centreName],
    [settings.semesterTitle],
    [settings.reportTitle],
    [`Date: ${formatDisplayDate(date)} (${sessionSlot}) | Batch: ${batch}`],
    ['S No', 'Roll No', 'Name of The Student', 'Branch', 'Pat Batch', 'Batch', 'Status', 'Remarks'],
    ...filtered.map((s, idx) => [
      idx + 1,
      s.rollNo,
      s.name,
      s.branch,
      s.patBatch,
      s.batch,
      s.status === 'P' ? 'Present' : s.status === 'A' ? 'Absent' : 'Unmarked',
      s.remarks || '',
    ]),
    [],
    ['', '', '', '', settings.signatoryTitle],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 7 },
    { wch: 15 },
    { wch: 38 },
    { wch: 16 },
    { wch: 12 },
    { wch: 8 },
    { wch: 11 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, batch);
  XLSX.writeFile(wb, `IARE_${batch}_${date}_${sessionSlot}_${mode}.xlsx`);
}
