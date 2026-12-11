import React, { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import { parseStudentsWorkbook, type ParsedExcelResult } from '../utils/excelParser';

interface ImportModalProps {
  onClose: () => void;
  onImported: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ onClose, onImported }) => {
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedExcelResult | null>(null);
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleFileChange = async (selected: File | null, sheet?: string) => {
    if (!selected) return;
    setFile(selected);
    setError('');
    setSuccessMsg('');
    try {
      const result = await parseStudentsWorkbook(selected, sheet);
      setParsed(result);
    } catch (err) {
      setParsed(null);
      setError(err instanceof Error ? err.message : 'Unable to parse Excel/CSV file.');
    }
  };

  const handleConfirmImport = async () => {
    if (!parsed || parsed.students.length === 0) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.importStudents(parsed.students, mode);
      setSuccessMsg(`Imported ${res.importedCount} students successfully.`);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import student list.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            <h2 className="font-bold text-slate-900 text-base">Import Student Excel / CSV Sheet</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <p className="text-xs text-slate-600 leading-relaxed">
            All <strong>928 students</strong> (A1–A4 &amp; B1–B4) are already pre-loaded. Use this tool whenever you want to update or replace the roster from a new <code className="bg-slate-100 px-1 py-0.5 rounded">.xlsx</code> or <code className="bg-slate-100 px-1 py-0.5 rounded">.csv</code> sheet (IARE multi-row headers are automatically detected).
          </p>

          <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/60">
            <Upload className="w-7 h-7 text-blue-600 mx-auto mb-2" />
            <span className="text-sm font-semibold text-slate-800 block">
              {file ? file.name : 'Click to select .xlsx, .xls, or .csv file'}
            </span>
            <span className="text-xs text-slate-500 mt-1 block">
              Required columns: Roll No, Name of the Student, Branch, Pat/Skill Batch, Batch
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {parsed && (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
              {parsed.sheetNames.length > 1 && file && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Select Worksheet Tab</label>
                  <select
                    value={parsed.selectedSheet}
                    onChange={(e) => handleFileChange(file, e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    {parsed.sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Detected Students:</span>
                <span className="font-bold text-blue-700 text-sm">{parsed.students.length}</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Object.entries(parsed.batchCounts)
                  .sort((a, b) => a[0].localeCompare(b[0]))
                  .map(([b, cnt]) => (
                    <span
                      key={b}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                    >
                      {b}: {cnt}
                    </span>
                  ))}
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <span className="block text-xs font-semibold text-slate-600">Import Mode</span>
                <div className="flex gap-3 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={mode === 'replace'}
                      onChange={() => setMode('replace')}
                    />
                    <span>Replace existing roster</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={mode === 'append'}
                      onChange={() => setMode('append')}
                    />
                    <span>Append to existing roster</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.students.length === 0 || loading}
            onClick={handleConfirmImport}
            className="px-4 py-2 rounded-xl bg-[#0f2942] hover:bg-[#173c5f] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {loading ? 'Importing...' : `Import ${parsed?.students.length ?? 0} Students`}
          </button>
        </div>
      </div>
    </div>
  );
};
