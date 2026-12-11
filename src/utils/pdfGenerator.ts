import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ReportSettings, StudentAttendanceRow } from '../types';

export type PdfFilterMode = 'present' | 'absent' | 'all';

export interface GeneratePdfParams {
  mode: PdfFilterMode;
  batch: string;
  date: string; // YYYY-MM-DD
  sessionSlot: 'FN' | 'AN';
  facultyName: string;
  students: StudentAttendanceRow[];
  settings: ReportSettings;
}

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function generateAttendancePdf({
  mode,
  batch,
  date,
  sessionSlot,
  facultyName,
  students,
  settings,
}: GeneratePdfParams): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  const totalCount = students.length;
  const presentCount = students.filter((s) => s.status === 'P').length;
  const absentCount = students.filter((s) => s.status === 'A').length;
  const unmarkedCount = totalCount - presentCount - absentCount;
  const percentage = totalCount > 0 ? ((presentCount / totalCount) * 100).toFixed(1) : '0.0';

  const filtered =
    mode === 'present'
      ? students.filter((s) => s.status === 'P')
      : mode === 'absent'
        ? students.filter((s) => s.status === 'A')
        : students;

  // Optional Institution Logo
  let y = 12;
  if (settings.logoDataUrl) {
    try {
      doc.addImage(settings.logoDataUrl, marginX, y, 18, 18);
    } catch {
      // Ignore malformed logo image gracefully
    }
  }

  // Official Institution Header (Centered)
  doc.setTextColor(15, 41, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(settings.institutionName || 'INSTITUTE OF AERONAUTICAL ENGINEERING', pageWidth / 2, y + 4, {
    align: 'center',
  });

  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(settings.institutionSubtitle || '(AUTONOMOUS)', pageWidth / 2, y + 9, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(settings.institutionAddress || 'Dundigal - 500 043, Hyderabad', pageWidth / 2, y + 13.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(29, 78, 216);
  doc.text(settings.centreName || 'AI EXPERIENCE CENTRE', pageWidth / 2, y + 19, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(settings.semesterTitle || 'B. TECH VI SEMESTER', pageWidth / 2, y + 24, { align: 'center' });

  doc.setFontSize(10.5);
  doc.text(settings.reportTitle || 'BOOTCAMP ON AI EXPERIENCE ATTENDANCE REPORT', pageWidth / 2, y + 29.5, {
    align: 'center',
  });

  y += 33;

  // Divider line
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 4;

  // Report Type Banner
  const modeMeta =
    mode === 'present'
      ? { label: 'PRESENTEES LIST', bg: [220, 252, 231] as const, fg: [22, 101, 52] as const }
      : mode === 'absent'
        ? { label: 'ABSENTEES LIST', bg: [254, 226, 226] as const, fg: [153, 27, 27] as const }
        : { label: 'CONSOLIDATED ATTENDANCE REPORT', bg: [219, 234, 254] as const, fg: [30, 58, 138] as const };

  doc.setFillColor(modeMeta.bg[0], modeMeta.bg[1], modeMeta.bg[2]);
  doc.roundedRect(marginX, y, pageWidth - marginX * 2, 15, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(modeMeta.fg[0], modeMeta.fg[1], modeMeta.fg[2]);
  doc.text(modeMeta.label, marginX + 4, y + 5.5);

  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  const formattedDate = formatDisplayDate(date);
  doc.text(`Date: ${formattedDate} (${sessionSlot})   |   Batch: ${batch}`, pageWidth - marginX - 4, y + 5.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const unmarkedPart = unmarkedCount > 0 ? `   •   Unmarked: ${unmarkedCount}` : '';
  doc.text(
    `Total Strength: ${totalCount}   •   Present: ${presentCount}   •   Absent: ${absentCount}${unmarkedPart}   •   Attendance: ${percentage}%`,
    marginX + 4,
    y + 11.5
  );
  doc.text(`Faculty: ${facultyName}`, pageWidth - marginX - 4, y + 11.5, { align: 'right' });

  y += 19;

  // Table rows
  const bodyRows = filtered.map((s, idx) => [
    String(idx + 1),
    s.rollNo,
    s.name,
    s.branch,
    s.patBatch || '-',
    s.batch,
    s.status === 'P' ? 'Present' : s.status === 'A' ? 'Absent' : 'Unmarked',
    s.remarks || '',
  ]);

  if (bodyRows.length === 0) {
    bodyRows.push([
      '-',
      '-',
      mode === 'absent' ? 'Zero absentees in this batch.' : 'No matching student records.',
      '-',
      '-',
      batch,
      '-',
      '',
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 26 },
    head: [['S No', 'Roll No', 'Name of the Student', 'Branch', 'Pat Batch', 'Batch', 'Status', 'Remarks']],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 41, 66],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.2,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 24, font: 'courier', fontStyle: 'bold' },
      2: { cellWidth: 56 },
      3: { cellWidth: 24 },
      4: { cellWidth: 18, halign: 'center' },
      5: { cellWidth: 13, halign: 'center' },
      6: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 24 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 6) {
        const val = String(data.cell.raw);
        if (val === 'Present') {
          data.cell.styles.textColor = [22, 101, 52];
          data.cell.styles.fillColor = [240, 253, 244];
        } else if (val === 'Absent') {
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fillColor = [254, 242, 242];
        }
      }
    },
  });

  // Official Footer Signature Block on final page
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = ((doc as any).lastAutoTable?.finalY as number | undefined) ?? y + 20;
  let sigY = finalY + 14;
  if (sigY > pageHeight - 18) {
    doc.addPage();
    sigY = 28;
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(marginX, sigY, marginX + 48, sigY);
  doc.line(pageWidth - marginX - 48, sigY, pageWidth - marginX, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Faculty Signature', marginX, sigY + 4.5);
  doc.text(settings.signatoryTitle || 'DEAN - AIEC', pageWidth - marginX, sigY + 4.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Marked by: ${facultyName}`, marginX, sigY + 8.5);

  // Page numbering on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${settings.institutionName} • Batch ${batch} • ${formattedDate} (${sessionSlot})`,
      marginX,
      pageHeight - 7
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const suffix = mode === 'present' ? 'Presentees' : mode === 'absent' ? 'Absentees' : 'Consolidated';
  doc.save(`IARE_${batch}_${date}_${sessionSlot}_${suffix}.pdf`);
}
