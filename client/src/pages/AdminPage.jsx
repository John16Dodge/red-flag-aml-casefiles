import React, { useEffect, useState } from 'react';
import { BarChart3, ShieldAlert, Users, FilePlus2, Download } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';

export function AdminPage() {
  const { token, profile } = useAuth();
  const isAdmin = profile?.role === 'administrator';
  const [flagged, setFlagged] = useState([]);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [cases, setCases] = useState([]);
  const [newCaseJson, setNewCaseJson] = useState('');
  const [newCaseTitle, setNewCaseTitle] = useState('');
  const [newCaseSource, setNewCaseSource] = useState('seasonal');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function loadAll() {
    setError('');
    try {
      const repRes = await apiRequest('/admin/reports', { token });
      setFlagged(repRes.flagged || []);

      if (isAdmin) {
        const [stRes, uRes, cRes] = await Promise.all([
          apiRequest('/admin/stats', { token }),
          apiRequest('/admin/users', { token }),
          apiRequest('/admin/cases', { token })
        ]);
        setStats(stRes.stats);
        setUsers(uRes.users || []);
        setCases(cRes.cases || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  async function moderate(caseId, action) {
    await apiRequest(`/admin/cases/${caseId}/moderate`, {
      method: 'POST',
      token,
      body: { action }
    });
    setMsg(`Scenario ${action}d.`);
    await loadAll();
  }

  async function changeRole(userId, role) {
    await apiRequest(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      token,
      body: { role }
    });
    setMsg('User role updated.');
    await loadAll();
  }

  async function toggleCaseActive(c) {
    await apiRequest(`/admin/cases/${c.id}`, {
      method: 'PATCH',
      token,
      body: { is_active: !c.is_active }
    });
    await loadAll();
  }

  async function createNewCase(e) {
    e.preventDefault();
    setError('');
    try {
      const parsed = JSON.parse(newCaseJson);
      await apiRequest('/admin/cases', {
        method: 'POST',
        token,
        body: {
          title: newCaseTitle,
          source: newCaseSource,
          difficulty: 'standard',
          case_payload: parsed
        }
      });
      setMsg('New dynamic case published without redeploying!');
      setNewCaseTitle('');
      setNewCaseJson('');
      await loadAll();
    } catch (err) {
      setError(`Invalid case JSON or payload: ${err.message}`);
    }
  }

  async function downloadBackup() {
    const backup = await apiRequest('/admin/backup', { token });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aml-casefiles-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="noir-folder rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">
            {isAdmin ? 'Administrator Content & Operations Console' : 'Moderator Review Queue'}
          </h1>
          <p className="text-xs text-slate-400">Manage flagged community scenarios, dynamic cases, roles, and backups.</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={downloadBackup}
            className="flex items-center gap-1.5 rounded border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300"
          >
            <Download className="h-3.5 w-3.5" />
            Export Content Backup (JSON)
          </button>
        )}
      </div>

      {msg && <div className="rounded border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-200">{msg}</div>}
      {error && <div className="rounded border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">{error}</div>}

      {/* Stats (FR-23) */}
      {isAdmin && stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Registered Users', stats.total_users],
            ['Active & Hidden Cases', stats.total_cases],
            ['Completed Runs', stats.completed_attempts],
            ['Avg Score', `${stats.average_score_pct}%`]
          ].map(([label, val]) => (
            <div key={label} className="noir-folder rounded-lg p-4">
              <div className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1">
                <BarChart3 className="h-3.5 w-3.5 text-amber-400" />
                {label}
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-100">{val}</div>
            </div>
          ))}
        </div>
      )}

      {/* Moderation Queue (FR-19) */}
      <div className="noir-folder rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold uppercase text-red-300 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" />
          Reported / Auto-Hidden Scenarios ({flagged.length})
        </h2>
        {flagged.length === 0 ? (
          <p className="text-xs text-slate-400">No flagged scenarios awaiting review.</p>
        ) : (
          <div className="space-y-3">
            {flagged.map((c) => (
              <div key={c.id} className="rounded border border-slate-800 bg-slate-900/70 p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-100">
                    {c.title} ({c.is_hidden ? 'AUTO-HIDDEN' : 'VISIBLE'} · {c.report_count} reports)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => moderate(c.id, 'restore')}
                      className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => moderate(c.id, 'retire')}
                      className="rounded bg-red-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Retire
                    </button>
                  </div>
                </div>
                <div className="text-slate-400">
                  Reasons: {(c.reports || []).map((r) => r.reason).join(' | ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admin Case Management & Dynamic Seasonal Creator (FR-21, SP-31) */}
      {isAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="noir-folder rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold uppercase text-amber-300">Manage Cases</h2>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
              {cases.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/60 p-2.5">
                  <div>
                    <div className="font-semibold text-slate-100">{c.title}</div>
                    <div className="text-slate-400">
                      {c.source} · {c.is_active ? 'Active' : 'Retired'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCaseActive(c)}
                    className="rounded border border-slate-700 px-2.5 py-1 text-slate-200 hover:border-amber-500"
                  >
                    {c.is_active ? 'Retire' : 'Activate'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={createNewCase} className="noir-folder rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold uppercase text-amber-300 flex items-center gap-2">
              <FilePlus2 className="h-4 w-4" />
              Add Dynamic / Seasonal Case (No Redeploy)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newCaseTitle}
                onChange={(e) => setNewCaseTitle(e.target.value)}
                placeholder="Case Title"
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
              />
              <select
                value={newCaseSource}
                onChange={(e) => setNewCaseSource(e.target.value)}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
              >
                <option value="seasonal">Seasonal Twist</option>
                <option value="official">Official Case</option>
              </select>
            </div>
            <textarea
              rows={5}
              required
              value={newCaseJson}
              onChange={(e) => setNewCaseJson(e.target.value)}
              placeholder='Paste case_payload JSON (must include "stages": [...])'
              className="w-full rounded border border-slate-700 bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100"
            />
            <button type="submit" className="rounded bg-amber-500 px-4 py-2 font-bold text-slate-950">
              Publish Case Data
            </button>
          </form>
        </div>
      )}

      {/* User & Role Management (FR-22) */}
      {isAdmin && (
        <div className="noir-folder rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold uppercase text-slate-200 flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" />
            Users & Roles
          </h2>
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left">
              <thead className="border-b border-slate-800 text-slate-400 uppercase font-mono">
                <tr>
                  <th className="py-2 pr-3">Display Name</th>
                  <th className="py-2 pr-3">Level</th>
                  <th className="py-2 pr-3">Points</th>
                  <th className="py-2">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2 pr-3 font-medium text-slate-200">{u.display_name}</td>
                    <td className="py-2 pr-3 text-slate-400">{u.current_level}</td>
                    <td className="py-2 pr-3 text-slate-400">{u.total_points}</td>
                    <td className="py-2">
                      <select
                        value={u.role}
                        onChange={(e) => changeRole(u.id, e.target.value)}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                      >
                        <option value="player">player</option>
                        <option value="moderator">moderator</option>
                        <option value="administrator">administrator</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
