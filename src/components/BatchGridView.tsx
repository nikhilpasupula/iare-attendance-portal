import React from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { BatchInfo } from '../types';

interface BatchGridViewProps {
  batches: BatchInfo[];
  totalStudents: number;
  date: string;
  sessionSlot: 'FN' | 'AN';
  loading: boolean;
  error?: string;
  onChangeDate: (date: string) => void;
  onChangeSession: (slot: 'FN' | 'AN') => void;
  onRefresh: () => void;
  onSelectBatch: (batch: string) => void;
}

export const BatchGridView: React.FC<BatchGridViewProps> = ({
  batches,
  totalStudents,
  date,
  sessionSlot,
  loading,
  error,
  onChangeDate,
  onChangeSession,
  onRefresh,
  onSelectBatch,
}) => {
  const groupA = batches.filter((b) => b.batch.startsWith('A'));
  const groupB = batches.filter((b) => b.batch.startsWith('B'));
  const others = batches.filter((b) => !b.batch.startsWith('A') && !b.batch.startsWith('B'));

  const markedBatchesCount = batches.filter((b) => b.attendance?.marked).length;
  const totalPresent = batches.reduce((acc, b) => acc + (b.attendance?.presentCount ?? 0), 0);
  const totalAbsent = batches.reduce((acc, b) => acc + (b.attendance?.absentCount ?? 0), 0);

  const renderBatchCard = (item: BatchInfo) => {
    const isGroupA = item.batch.startsWith('A');
    const att = item.attendance;
    const pct = att && att.totalCount > 0 ? Math.round((att.presentCount / att.totalCount) * 100) : 0;
    const branchEntries = Object.entries(item.branches).sort((a, b) => b[1] - a[1]);

    return (
      <button
        key={item.batch}
        type="button"
        onClick={() => onSelectBatch(item.batch)}
        className="group text-left bg-white rounded-2xl border border-slate-200 hover:border-blue-500 hover:shadow-lg transition-all p-5 flex flex-col justify-between cursor-pointer relative overflow-hidden"
      >
        <div
          className={`absolute top-0 left-0 right-0 h-1 ${
            att?.marked
              ? 'bg-emerald-500'
              : isGroupA
                ? 'bg-[#0f2942]'
                : 'bg-indigo-600'
          }`}
        />

        <div>
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  Batch {item.batch}
                </span>
                {item.patBatches.map((pb) => (
                  <span
                    key={pb}
                    className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                  >
                    {pb}
                  </span>
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <strong className="text-slate-700">{item.totalStudents}</strong> Students
              </p>
            </div>

            {att?.marked ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                <Clock className="w-3.5 h-3.5" />
                Pending
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {branchEntries.map(([branch, count]) => (
              <span
                key={branch}
                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200/80"
              >
                {branch}: {count}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100">
          {att?.marked ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-emerald-700 font-semibold">Present: {att.presentCount}</span>
                <span className="text-rose-600 font-semibold">Absent: {att.absentCount}</span>
                <span className="font-bold text-slate-800">{pct}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span className="truncate">By {att.markedByName}</span>
                <span className="inline-flex items-center gap-1 text-blue-600 font-semibold group-hover:translate-x-0.5 transition">
                  Open / PDF <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Not marked for {sessionSlot}</span>
              <span className="inline-flex items-center gap-1 text-blue-700 font-semibold group-hover:translate-x-0.5 transition">
                Take Attendance <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Controls & Summary Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Select Batch to Mark Attendance
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {batches.length} Batches • <strong>{totalStudents}</strong> Enrolled Students • Choose date &amp; session, then select a batch
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <input
                type="date"
                value={date}
                onChange={(e) => onChangeDate(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-800 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => onChangeSession('FN')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  sessionSlot === 'FN'
                    ? 'bg-[#0f2942] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                FN (Forenoon)
              </button>
              <button
                type="button"
                onClick={() => onChangeSession('AN')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  sessionSlot === 'AN'
                    ? 'bg-[#0f2942] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                AN (Afternoon)
              </button>
            </div>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Day KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200/70">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Strength</p>
            <p className="text-lg font-bold text-slate-900 mt-0.5">{totalStudents}</p>
          </div>
          <div className="rounded-xl bg-blue-50/70 px-3.5 py-2.5 border border-blue-200/70">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">Batches Saved</p>
            <p className="text-lg font-bold text-blue-900 mt-0.5">
              {markedBatchesCount} / {batches.length}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 px-3.5 py-2.5 border border-emerald-200/70">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Total Present</p>
            <p className="text-lg font-bold text-emerald-800 mt-0.5">{totalPresent}</p>
          </div>
          <div className="rounded-xl bg-rose-50/70 px-3.5 py-2.5 border border-rose-200/70">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">Total Absent</p>
            <p className="text-lg font-bold text-rose-800 mt-0.5">{totalAbsent}</p>
          </div>
        </div>
      </div>

      {/* Group A (A1 - A4) */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && batches.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No batches loaded yet. Click <strong>Refresh</strong> or import a student roster sheet.
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Group A Batches (A1 – A4)
          </h2>
          <span className="text-xs text-slate-500">
            {groupA.reduce((s, b) => s + b.totalStudents, 0)} Students
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {groupA.map(renderBatchCard)}
        </div>
      </section>

      {/* Group B (B1 - B4) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Group B Batches (B1 – B4)
          </h2>
          <span className="text-xs text-slate-500">
            {groupB.reduce((s, b) => s + b.totalStudents, 0)} Students
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {groupB.map(renderBatchCard)}
        </div>
      </section>

      {others.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">Additional Batches</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {others.map(renderBatchCard)}
          </div>
        </section>
      )}
    </div>
  );
};
