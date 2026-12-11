import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  RotateCcw,
  Save,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { AttendanceStatus, FacultyUser, ReportSettings, StudentAttendanceRow } from '../types';
import { exportAttendanceExcel } from '../utils/excelParser';
import { formatDisplayDate, generateAttendancePdf, type PdfFilterMode } from '../utils/pdfGenerator';

interface AttendanceSheetViewProps {
  batch: string;
  date: string;
  sessionSlot: 'FN' | 'AN';
  rosterVersion?: number;
  user: FacultyUser;
  settings: ReportSettings;
  onChangeDate: (date: string) => void;
  onChangeSession: (slot: 'FN' | 'AN') => void;
  onBack: () => void;
  onSaved: () => void;
}

export const AttendanceSheetView: React.FC<AttendanceSheetViewProps> = ({
  batch,
  date,
  sessionSlot,
  rosterVersion = 0,
  user,
  settings,
  onChangeDate,
  onChangeSession,
  onBack,
  onSaved,
}) => {
  const [students, setStudents] = useState<StudentAttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [savedMeta, setSavedMeta] = useState<{
    markedByName: string;
    updatedAt: string;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [patFilter, setPatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'P' | 'A' | 'UNMARKED'>('ALL');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const loadSeqRef = useRef(0);

  const loadBatch = async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError('');
    setBannerMsg('');
    setStudents([]);
    setSavedMeta(null);
    setHasUnsavedChanges(false);
    try {
      const data = await api.getBatchStudents(batch, date, sessionSlot);
      if (seq !== loadSeqRef.current) return;
      setStudents(data.students);
      setSavedMeta(
        data.savedSession
          ? { markedByName: data.savedSession.markedByName, updatedAt: data.savedSession.updatedAt }
          : null
      );
      setHasUnsavedChanges(false);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load batch students.');
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    setSearch('');
    setBranchFilter('ALL');
    setPatFilter('ALL');
    setStatusFilter('ALL');
  }, [batch]);

  useEffect(() => {
    loadBatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, date, sessionSlot, rosterVersion]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const confirmDiscardIfNeeded = (actionLabel: string): boolean => {
    if (!hasUnsavedChanges) return true;
    return window.confirm(`You have unsaved attendance changes for Batch ${batch}. Discard changes and ${actionLabel}?`);
  };

  const branches = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.branch))).sort();
  }, [students]);

  const patBatches = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.patBatch).filter(Boolean))).sort();
  }, [students]);

  const counts = useMemo(() => {
    const total = students.length;
    const present = students.filter((s) => s.status === 'P').length;
    const absent = students.filter((s) => s.status === 'A').length;
    const unmarked = total - present - absent;
    const pct = total > 0 ? ((present / total) * 100).toFixed(1) : '0.0';
    return { total, present, absent, unmarked, pct };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (branchFilter !== 'ALL' && s.branch !== branchFilter) return false;
      if (patFilter !== 'ALL' && s.patBatch !== patFilter) return false;
      if (statusFilter === 'P' && s.status !== 'P') return false;
      if (statusFilter === 'A' && s.status !== 'A') return false;
      if (statusFilter === 'UNMARKED' && s.status !== null) return false;
      if (q && !s.rollNo.toLowerCase().includes(q) && !s.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [students, search, branchFilter, patFilter, statusFilter]);

  const setStudentStatus = (id: number, status: AttendanceStatus) => {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    setHasUnsavedChanges(true);
    setError('');
    setBannerMsg('');
  };

  const setStudentRemarks = (id: number, remarks: string) => {
    setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, remarks } : s)));
    setHasUnsavedChanges(true);
  };

  const applyBulk = (targetStatus: AttendanceStatus, onlyFiltered = false, onlyUnmarked = false) => {
    if (targetStatus === null && counts.present + counts.absent > 0) {
      if (!window.confirm('Reset all marked Present/Absent statuses in this sheet back to Unmarked?')) {
        return;
      }
    }
    const filteredIds = new Set(filteredStudents.map((s) => s.id));
    setStudents((prev) =>
      prev.map((s) => {
        if (onlyFiltered && !filteredIds.has(s.id)) return s;
        if (onlyUnmarked && s.status !== null) return s;
        return { ...s, status: targetStatus };
      })
    );
    setHasUnsavedChanges(true);
    setError('');
    setBannerMsg('');
  };

  const handleSave = async (fillUnmarkedWith?: 'P' | 'A') => {
    setError('');
    setBannerMsg('');

    let nextStudents = students;
    if (fillUnmarkedWith) {
      nextStudents = students.map((s) => (s.status === null ? { ...s, status: fillUnmarkedWith } : s));
      setStudents(nextStudents);
    }

    const unmarkedCount = nextStudents.filter((s) => s.status === null).length;
    if (unmarkedCount > 0) {
      setError(`${unmarkedCount} student(s) are still unmarked. Mark all students Present/Absent or fill remaining unmarked students.`);
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveAttendance({
        batch,
        date,
        sessionSlot,
        records: nextStudents.map((s) => ({
          studentId: s.id,
          status: s.status as 'P' | 'A',
          remarks: s.remarks,
        })),
      });
      setSavedMeta({
        markedByName: res.session.markedByName,
        updatedAt: res.session.updatedAt,
      });
      setHasUnsavedChanges(false);
      setBannerMsg(
        `Attendance saved for Batch ${batch} (${formatDisplayDate(date)} ${sessionSlot}) — ${res.session.presentCount} Present, ${res.session.absentCount} Absent.`
      );
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = (mode: PdfFilterMode) => {
    setError('');
    if (counts.present + counts.absent === 0) {
      setError('Please mark attendance before generating a PDF report.');
      return;
    }
    generateAttendancePdf({
      mode,
      batch,
      date,
      sessionSlot,
      facultyName: savedMeta?.markedByName || user.fullName,
      students,
      settings,
    });
  };

  const handleDownloadExcel = () => {
    setError('');
    if (counts.present + counts.absent === 0) {
      setError('Please mark attendance before exporting to Excel.');
      return;
    }
    exportAttendanceExcel({
      batch,
      date,
      sessionSlot,
      students,
      settings,
      mode: 'all',
    });
  };

  const reviewUnmarked = () => {
    setSearch('');
    setBranchFilter('ALL');
    setPatFilter('ALL');
    setStatusFilter('UNMARKED');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-48 sm:pb-32 space-y-4">
      {/* Top Batch Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (confirmDiscardIfNeeded('go back to all batches')) onBack();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              8 Batches
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900">Batch {batch}</h1>
                {patBatches.map((pb) => (
                  <span
                    key={pb}
                    className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    {pb}
                  </span>
                ))}
                {savedMeta && !hasUnsavedChanges && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCheck className="w-3.5 h-3.5" />
                    Saved by {savedMeta.markedByName}
                  </span>
                )}
                {hasUnsavedChanges && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    Unsaved Changes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {formatDisplayDate(date)} ({sessionSlot}) • {counts.total} Students
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={date}
              onChange={(e) => {
                const next = e.target.value;
                if (!next || next === date) return;
                if (confirmDiscardIfNeeded(`switch date to ${formatDisplayDate(next)}`)) {
                  onChangeDate(next);
                }
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800"
            />
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  if (sessionSlot !== 'FN' && confirmDiscardIfNeeded('switch to FN session')) {
                    onChangeSession('FN');
                  }
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  sessionSlot === 'FN' ? 'bg-[#0f2942] text-white' : 'text-slate-600'
                }`}
              >
                FN
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sessionSlot !== 'AN' && confirmDiscardIfNeeded('switch to AN session')) {
                    onChangeSession('AN');
                  }
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  sessionSlot === 'AN' ? 'bg-[#0f2942] text-white' : 'text-slate-600'
                }`}
              >
                AN
              </button>
            </div>
          </div>
        </div>

        {/* Live Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4 pt-4 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 px-3 py-2 border border-slate-200/70">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Total</span>
            <p className="text-lg font-bold text-slate-900">{counts.total}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 px-3 py-2 border border-emerald-200/70">
            <span className="text-[11px] font-semibold uppercase text-emerald-700">Present</span>
            <p className="text-lg font-bold text-emerald-800">{counts.present}</p>
          </div>
          <div className="rounded-xl bg-rose-50 px-3 py-2 border border-rose-200/70">
            <span className="text-[11px] font-semibold uppercase text-rose-700">Absent</span>
            <p className="text-lg font-bold text-rose-800">{counts.absent}</p>
          </div>
          <div className="rounded-xl bg-amber-50 px-3 py-2 border border-amber-200/70">
            <span className="text-[11px] font-semibold uppercase text-amber-700">Unmarked</span>
            <p className="text-lg font-bold text-amber-800">{counts.unmarked}</p>
          </div>
          <div className="rounded-xl bg-blue-50 px-3 py-2 border border-blue-200/70 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold uppercase text-blue-700">Attendance %</span>
            <p className="text-lg font-bold text-blue-900">{counts.pct}%</p>
          </div>
        </div>
      </div>

      {/* Saved Session Notice (when editing an existing saved record) */}
      {savedMeta && !hasUnsavedChanges && !bannerMsg && !loading && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Loaded previously saved attendance for <strong>{formatDisplayDate(date)} ({sessionSlot})</strong> — marked by{' '}
              <strong>{savedMeta.markedByName}</strong>. Edit any row or click <strong>Reset All</strong> to take fresh attendance.
            </span>
          </div>
        </div>
      )}

      {/* Notifications */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          {counts.unmarked > 0 && counts.unmarked < counts.total && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={reviewUnmarked}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 text-xs font-semibold cursor-pointer"
              >
                Show Unmarked ({counts.unmarked})
              </button>
              <button
                type="button"
                onClick={() => handleSave('P')}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Mark Unmarked Present &amp; Save
              </button>
              <button
                type="button"
                onClick={() => handleSave('A')}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Mark Unmarked Absent &amp; Save
              </button>
            </div>
          )}
        </div>
      )}

      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span>{bannerMsg}</span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadPdf('present')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Presentees PDF
            </button>
            <button
              type="button"
              onClick={() => handleDownloadPdf('absent')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Absentees PDF
            </button>
          </div>
        </div>
      )}

      {/* Search, Filters & Bulk Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Roll No or Student Name..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50"
            >
              <option value="ALL">All Branches</option>
              {branches.map((br) => (
                <option key={br} value={br}>
                  {br}
                </option>
              ))}
            </select>

            {patBatches.length > 1 && (
              <select
                value={patFilter}
                onChange={(e) => setPatFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50"
              >
                <option value="ALL">All Pat Batches</option>
                {patBatches.map((pb) => (
                  <option key={pb} value={pb}>
                    {pb}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {(['ALL', 'P', 'A', 'UNMARKED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st === 'P' ? 'Present' : st === 'A' ? 'Absent' : 'Unmarked'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">Quick Mark:</span>
            <button
              type="button"
              onClick={() => applyBulk('P', true, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Mark {filteredStudents.length === students.length ? 'All' : 'Filtered'} Present
            </button>
            <button
              type="button"
              onClick={() => applyBulk('A', true, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Mark {filteredStudents.length === students.length ? 'All' : 'Filtered'} Absent
            </button>
            {counts.unmarked > 0 && counts.unmarked < counts.total && (
              <>
                <button
                  type="button"
                  onClick={() => applyBulk('P', false, true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold transition cursor-pointer"
                  title="Keep already marked students unchanged and mark only unmarked students Present"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Fill Unmarked Present ({counts.unmarked})
                </button>
                <button
                  type="button"
                  onClick={() => applyBulk('A', false, true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-xs font-semibold transition cursor-pointer"
                  title="Keep already marked students unchanged and mark only unmarked students Absent"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Fill Unmarked Absent ({counts.unmarked})
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => applyBulk(null, false, false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All
            </button>
          </div>

          <span className="text-xs text-slate-500">
            Showing <strong>{filteredStudents.length}</strong> of {students.length} students
          </span>
        </div>
      </div>

      {/* Student Attendance Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading Batch {batch} students...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-3 w-12 text-center">S.No</th>
                  <th className="py-3 px-3 w-32">Roll No</th>
                  <th className="py-3 px-3">Name of the Student</th>
                  <th className="py-3 px-3 w-32">Branch</th>
                  <th className="py-3 px-3 w-24 text-center">Pat Batch</th>
                  <th className="py-3 px-3 w-56 text-center">Attendance</th>
                  <th className="py-3 px-3 w-44">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((student) => {
                  const rowBg =
                    student.status === 'P'
                      ? 'bg-emerald-50/35'
                      : student.status === 'A'
                        ? 'bg-rose-50/45'
                        : 'bg-white';

                  return (
                    <tr key={student.id} className={`${rowBg} hover:bg-slate-50/90 transition-colors`}>
                      <td className="py-2.5 px-3 text-center text-xs font-medium text-slate-500">
                        {student.sno}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {student.rollNo}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {student.name}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {student.branch}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-slate-100 text-slate-700">
                          {student.patBatch}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setStudentStatus(student.id, 'P')}
                            className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer min-w-[78px] ${
                              student.status === 'P'
                                ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200'
                                : 'bg-white text-slate-600 border border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentStatus(student.id, 'A')}
                            className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer min-w-[78px] ${
                              student.status === 'A'
                                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-200'
                                : 'bg-white text-slate-600 border border-slate-200 hover:border-rose-400 hover:text-rose-700'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Absent
                          </button>
                          <button
                            type="button"
                            disabled={student.status === null}
                            onClick={() => setStudentStatus(student.id, null)}
                            title="Clear / Unmark this student"
                            className={`p-1.5 rounded-lg border text-xs transition ${
                              student.status !== null
                                ? 'border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer'
                                : 'border-transparent text-transparent pointer-events-none'
                            }`}
                            aria-label={`Unmark ${student.rollNo}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={student.remarks}
                          onChange={(e) => setStudentRemarks(student.id, e.target.value)}
                          placeholder="Optional note..."
                          className="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white/80 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </td>
                    </tr>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                      No students match the current search/filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sticky Bottom Action & PDF Export Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]">
        {error && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                {error}
              </span>
              {counts.unmarked > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={reviewUnmarked}
                    className="px-2.5 py-1 rounded-md bg-white border border-rose-300 text-rose-700 font-semibold cursor-pointer"
                  >
                    Review Unmarked ({counts.unmarked})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave('P')}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Mark Unmarked Present &amp; Save
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave('A')}
                    className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Mark Unmarked Absent &amp; Save
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="font-bold text-slate-900">Batch {batch}</span>
            <span>•</span>
            <span className="text-emerald-700 font-semibold">{counts.present} Present</span>
            <span className="text-rose-600 font-semibold">{counts.absent} Absent</span>
            {counts.unmarked > 0 && (
              <span className="text-amber-600 font-semibold">{counts.unmarked} Unmarked</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadPdf('present')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Presentees PDF ({counts.present})
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf('absent')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Absentees PDF ({counts.absent})
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPdf('all')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Full PDF
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Excel
            </button>

            <button
              type="button"
              disabled={saving || loading}
              onClick={() => handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f2942] hover:bg-[#173c5f] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
