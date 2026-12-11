import React, { useEffect, useState } from 'react';
import { Calendar, Download, FileText, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { AttendanceSessionSummary, FacultyUser, ReportSettings } from '../types';
import { formatDisplayDate, generateAttendancePdf, type PdfFilterMode } from '../utils/pdfGenerator';

interface HistoryViewProps {
  user: FacultyUser;
  settings: ReportSettings;
  onOpenBatch: (batch: string, date: string, sessionSlot: 'FN' | 'AN') => void;
}

const DEFAULT_BATCH_OPTIONS = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'];

export const HistoryView: React.FC<HistoryViewProps> = ({ user, settings, onOpenBatch }) => {
  const [sessions, setSessions] = useState<AttendanceSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [sessionFilter, setSessionFilter] = useState('');
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const batchOptions = Array.from(
    new Set([...DEFAULT_BATCH_OPTIONS, ...sessions.map((s) => s.batch)])
  );

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getHistory({
        batch: batchFilter || undefined,
        date: dateFilter || undefined,
        session: sessionFilter || undefined,
      });
      setSessions(res.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchFilter, dateFilter, sessionFilter]);

  const handleExportPdf = async (session: AttendanceSessionSummary, mode: PdfFilterMode) => {
    setDownloadingId(session.id);
    setError('');
    try {
      const detail = await api.getSessionDetail(session.id);
      generateAttendancePdf({
        mode,
        batch: detail.session.batch,
        date: detail.session.date,
        sessionSlot: detail.session.sessionSlot,
        facultyName: detail.session.markedByName,
        students: detail.records,
        settings,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (session: AttendanceSessionSummary) => {
    if (!window.confirm(`Delete saved attendance for Batch ${session.batch} (${session.date} ${session.sessionSlot})?`)) {
      return;
    }
    try {
      await api.deleteSession(session.id);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Saved Attendance History &amp; PDF Reports</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Download Presentees, Absentees, or Consolidated PDFs for any saved session.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50"
            >
              <option value="">All 8 Batches</option>
              {batchOptions.map((b) => (
                <option key={b} value={b}>
                  Batch {b}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-[11px] text-blue-600 font-semibold ml-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50"
            >
              <option value="">FN &amp; AN</option>
              <option value="FN">FN (Forenoon)</option>
              <option value="AN">AN (Afternoon)</option>
            </select>

            <button
              type="button"
              onClick={loadHistory}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading attendance records...</div>
        ) : sessions.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            No saved attendance sessions found yet. Select a batch from the <strong>Batches</strong> tab to mark attendance.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Date &amp; Session</th>
                  <th className="py-3 px-4">Batch</th>
                  <th className="py-3 px-4">Strength</th>
                  <th className="py-3 px-4">Present</th>
                  <th className="py-3 px-4">Absent</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4 text-right">PDF Reports &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sessions.map((s) => {
                  const pct = s.totalCount > 0 ? Math.round((s.presentCount / s.totalCount) * 100) : 0;
                  const canDelete = user.role === 'coordinator' || user.username === s.markedByUsername;

                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{formatDisplayDate(s.date)}</span>{' '}
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-700">
                          {s.sessionSlot}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onOpenBatch(s.batch, s.date, s.sessionSlot)}
                          className="font-bold text-blue-700 hover:underline cursor-pointer"
                        >
                          Batch {s.batch}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">{s.totalCount}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-emerald-700">{s.presentCount}</span>{' '}
                        <span className="text-xs text-slate-400">({pct}%)</span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-rose-600">{s.absentCount}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{s.markedByName}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={downloadingId === s.id}
                            onClick={() => handleExportPdf(s, 'present')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Presentees
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === s.id}
                            onClick={() => handleExportPdf(s, 'absent')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Absentees
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === s.id}
                            onClick={() => handleExportPdf(s, 'all')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Full
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete session"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
