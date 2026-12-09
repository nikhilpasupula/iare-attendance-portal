import React from 'react';
import {
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  History,
  LayoutGrid,
  LogOut,
  Settings,
} from 'lucide-react';
import type { FacultyUser } from '../types';

export type ActiveTab = 'batches' | 'history';

interface HeaderProps {
  user: FacultyUser;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  activeTab,
  onChangeTab,
  onOpenImport,
  onOpenSettings,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#0f2942] text-white shadow-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-blue-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm sm:text-base tracking-tight truncate">
                IARE Attendance Portal
              </span>
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/20 text-blue-200 border border-blue-400/30">
                <CalendarCheck className="w-3 h-3" />
                AI Experience Centre
              </span>
            </div>
            <p className="text-[11px] text-slate-300 truncate">
              B.Tech VI Sem • 8 Batches (A1–A4, B1–B4)
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => onChangeTab('batches')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
              activeTab === 'batches'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Batches</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('history')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">History &amp; PDFs</span>
          </button>

          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/10 transition cursor-pointer"
            title="Import / Update Student Excel Sheet"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span className="hidden lg:inline">Import Excel</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-200 hover:bg-white/10 transition cursor-pointer"
            title="PDF Format & Faculty Settings"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden lg:inline">Settings</span>
          </button>

          <div className="hidden md:flex items-center gap-2 pl-2 ml-1 border-l border-white/15">
            <div className="text-right leading-tight">
              <p className="text-xs font-semibold text-white">{user.fullName}</p>
              <p className="text-[10px] text-blue-200 uppercase tracking-wide">{user.role}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-400/30 transition cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
