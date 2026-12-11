import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { AttendanceSheetView } from './components/AttendanceSheetView';
import { BatchGridView } from './components/BatchGridView';
import { Header, type ActiveTab } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { ImportModal } from './components/ImportModal';
import { LoginView } from './components/LoginView';
import { SettingsModal } from './components/SettingsModal';
import type { BatchInfo, FacultyUser, ReportSettings } from './types';

const DEFAULT_SETTINGS: ReportSettings = {
  institutionName: 'INSTITUTE OF AERONAUTICAL ENGINEERING',
  institutionSubtitle: '(AUTONOMOUS)',
  institutionAddress: 'Dundigal - 500 043, Hyderabad',
  centreName: 'AI EXPERIENCE CENTRE',
  semesterTitle: 'B. TECH VI SEMESTER',
  reportTitle: 'BOOTCAMP ON AI EXPERIENCE ATTENDANCE REPORT',
  signatoryTitle: 'DEAN - AIEC',
  logoDataUrl: '',
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function App() {
  const [user, setUser] = useState<FacultyUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_SETTINGS);

  const [activeTab, setActiveTab] = useState<ActiveTab>('batches');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [sessionSlot, setSessionSlot] = useState<'FN' | 'AN'>('FN');
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);

  const [batches, setBatches] = useState<BatchInfo[]>([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchesError, setBatchesError] = useState('');
  const [rosterVersion, setRosterVersion] = useState(0);

  const [showImport, setShowImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getMe().then((r) => setUser(r.user)).catch(() => setUser(null)),
      api.getSettings().then((r) => setSettings(r.settings)).catch(() => {}),
    ]).finally(() => setAuthChecking(false));
  }, []);

  const loadBatches = useCallback(async () => {
    if (!user) return;
    setBatchesLoading(true);
    setBatchesError('');
    try {
      const res = await api.getBatches(selectedDate, sessionSlot);
      setBatches(res.batches);
      setTotalStudents(res.totalStudents);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load batches.';
      if (/authentication required|sign in|inactive/i.test(msg)) {
        setUser(null);
        setSelectedBatch(null);
      } else {
        setBatchesError(msg);
      }
    } finally {
      setBatchesLoading(false);
    }
  }, [user, selectedDate, sessionSlot]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setSelectedBatch(null);
    setActiveTab('batches');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300 text-sm">
        Loading IARE Faculty Attendance Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          api.getSettings().then((r) => setSettings(r.settings)).catch(() => {});
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Header
        user={user}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'history') {
            setSelectedBatch(null);
          }
        }}
        onOpenImport={() => setShowImport(true)}
        onOpenSettings={() => setShowSettings(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {activeTab === 'history' ? (
          <HistoryView
            user={user}
            settings={settings}
            onOpenBatch={(batch, date, slot) => {
              setSelectedDate(date);
              setSessionSlot(slot);
              setSelectedBatch(batch);
              setActiveTab('batches');
            }}
          />
        ) : selectedBatch ? (
          <AttendanceSheetView
            batch={selectedBatch}
            date={selectedDate}
            sessionSlot={sessionSlot}
            rosterVersion={rosterVersion}
            user={user}
            settings={settings}
            onChangeDate={setSelectedDate}
            onChangeSession={setSessionSlot}
            onBack={() => setSelectedBatch(null)}
            onSaved={loadBatches}
          />
        ) : (
          <BatchGridView
            batches={batches}
            totalStudents={totalStudents}
            date={selectedDate}
            sessionSlot={sessionSlot}
            loading={batchesLoading}
            error={batchesError}
            onChangeDate={setSelectedDate}
            onChangeSession={setSessionSlot}
            onRefresh={loadBatches}
            onSelectBatch={(b) => setSelectedBatch(b)}
          />
        )}
      </main>

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={() => {
            setRosterVersion((v) => v + 1);
            loadBatches();
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          user={user}
          settings={settings}
          onSaveSettings={(updated) => setSettings(updated)}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
