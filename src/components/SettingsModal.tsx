import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, KeyRound, Plus, Shield, Upload, Users, X } from 'lucide-react';
import { api } from '../api/client';
import type { FacultyAccountRow, FacultyUser, ReportSettings } from '../types';

interface SettingsModalProps {
  user: FacultyUser;
  settings: ReportSettings;
  onSaveSettings: (updated: ReportSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  user,
  settings,
  onSaveSettings,
  onClose,
}) => {
  const [tab, setTab] = useState<'pdf' | 'password' | 'faculty'>('pdf');
  const [form, setForm] = useState<ReportSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Change password state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');

  // Coordinator faculty management state
  const [facultyList, setFacultyList] = useState<FacultyAccountRow[]>([]);
  const [newUser, setNewUser] = useState({
    username: '',
    fullName: '',
    department: 'AI Experience Centre',
    role: 'faculty' as 'faculty' | 'coordinator',
    password: '',
  });

  useEffect(() => {
    if (tab === 'faculty' && user.role === 'coordinator') {
      api
        .listFaculty()
        .then((res) => setFacultyList(res.faculty))
        .catch((e) => setErr(e instanceof Error ? e.message : 'Failed to load faculty list.'));
    }
  }, [tab, user.role]);

  const handleSavePdfSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await api.updateSettings(form);
      onSaveSettings(res.settings);
      setMsg('PDF header & footer settings saved.');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = (file: File | null) => {
    if (!file) return;
    if (file.size > 900_000) {
      setErr('Please choose a logo image smaller than 900 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.changePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setMsg('Your faculty password has been updated.');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to change password.');
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await api.createFaculty(newUser);
      setNewUser({ username: '', fullName: '', department: 'AI Experience Centre', role: 'faculty', password: '' });
      const res = await api.listFaculty();
      setFacultyList(res.faculty);
      setMsg('New faculty account created.');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to create faculty account.');
    }
  };

  const toggleFacultyActive = async (row: FacultyAccountRow) => {
    setErr('');
    setMsg('');
    try {
      await api.updateFaculty(row.id, { isActive: !row.is_active });
      const res = await api.listFaculty();
      setFacultyList(res.faculty);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update faculty status.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900 text-base">Portal &amp; PDF Format Settings</h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex gap-4 bg-white">
          <button
            type="button"
            onClick={() => {
              setTab('pdf');
              setMsg('');
              setErr('');
            }}
            className={`pb-2.5 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'pdf' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            PDF Header &amp; Logo
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('password');
              setMsg('');
              setErr('');
            }}
            className={`pb-2.5 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'password' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            My Password
          </button>
          {user.role === 'coordinator' && (
            <button
              type="button"
              onClick={() => {
                setTab('faculty');
                setMsg('');
                setErr('');
              }}
              className={`pb-2.5 text-xs font-bold border-b-2 inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'faculty' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Faculty Accounts
            </button>
          )}
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-4">
          {err && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {err}
            </div>
          )}
          {msg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {msg}
            </div>
          )}

          {tab === 'pdf' && (
            <form onSubmit={handleSavePdfSettings} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Institution Name</label>
                  <input
                    type="text"
                    value={form.institutionName}
                    onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Subtitle</label>
                  <input
                    type="text"
                    value={form.institutionSubtitle}
                    onChange={(e) => setForm({ ...form, institutionSubtitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
                  <input
                    type="text"
                    value={form.institutionAddress}
                    onChange={(e) => setForm({ ...form, institutionAddress: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Centre / Department</label>
                  <input
                    type="text"
                    value={form.centreName}
                    onChange={(e) => setForm({ ...form, centreName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Semester Title</label>
                  <input
                    type="text"
                    value={form.semesterTitle}
                    onChange={(e) => setForm({ ...form, semesterTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Footer Signatory</label>
                  <input
                    type="text"
                    value={form.signatoryTitle}
                    onChange={(e) => setForm({ ...form, signatoryTitle: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Report Title</label>
                <input
                  type="text"
                  value={form.reportTitle}
                  onChange={(e) => setForm({ ...form, reportTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {form.logoDataUrl ? (
                    <img src={form.logoDataUrl} alt="College Logo" className="w-11 h-11 object-contain rounded-lg border border-slate-200 bg-white p-1" />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-slate-200/70 flex items-center justify-center text-[10px] text-slate-500 font-semibold">
                      No Logo
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold text-slate-800">College Logo (Optional)</p>
                    <p className="text-[11px] text-slate-500">Appears on the top-left of generated PDFs (PNG/JPG)</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => handleLogoUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {form.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, logoDataUrl: '' })}
                      className="text-xs text-rose-600 font-semibold cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#0f2942] hover:bg-[#173c5f] text-white text-xs font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save PDF Format'}
                </button>
              </div>
            </form>
          )}

          {tab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-3.5 max-w-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0f2942] hover:bg-[#173c5f] text-white text-xs font-bold cursor-pointer"
              >
                Update Password
              </button>
            </form>
          )}

          {tab === 'faculty' && user.role === 'coordinator' && (
            <div className="space-y-5">
              <form onSubmit={handleCreateFaculty} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> Add New Faculty Account
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Username (e.g. prof_sharma)"
                    value={newUser.username}
                    onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Full Name (e.g. Dr. R. Sharma)"
                    value={newUser.fullName}
                    onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Department"
                    value={newUser.department}
                    onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Initial Password (min 6 chars)"
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <select
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({ ...newUser, role: e.target.value === 'coordinator' ? 'coordinator' : 'faculty' })
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    <option value="faculty">Role: Faculty</option>
                    <option value="coordinator">Role: Coordinator</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#0f2942] text-white text-xs font-bold cursor-pointer"
                  >
                    Create Account
                  </button>
                </div>
              </form>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2.5 px-3">Username</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {facultyList.map((f) => (
                      <tr key={f.id}>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-800">{f.username}</td>
                        <td className="py-2 px-3 text-slate-700">{f.full_name}</td>
                        <td className="py-2 px-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                            <Shield className="w-3 h-3" />
                            {f.role}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleFacultyActive(f)}
                            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                              f.is_active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {f.is_active ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
