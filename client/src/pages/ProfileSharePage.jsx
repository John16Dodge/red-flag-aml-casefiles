import React, { useState } from 'react';
import { Award, Trash2, Shield } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';
import { ShareResultCard } from '../components/share-card/ShareResultCard.jsx';

export function ProfileSharePage({ onNavigate }) {
  const { token, isAuthenticated, user, profile, badges, refreshProfile, deleteAccount } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl noir-folder rounded-xl p-6 text-center space-y-3">
        <h1 className="text-xl font-bold text-slate-100">Badges & Privacy</h1>
        <p className="text-xs text-slate-300">Sign in to view your earned badges, manage result-card sharing, or delete your account.</p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="rounded bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  async function toggleSharing() {
    const nextVal = !profile.share_enabled;
    await apiRequest('/profile/me', {
      method: 'PATCH',
      token,
      body: { share_enabled: nextVal }
    });
    await refreshProfile();
    setStatusMsg(nextVal ? 'Public result-card sharing enabled.' : 'Sharing disabled.');
  }

  async function handleDelete() {
    await deleteAccount();
    onNavigate('campaign');
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="noir-folder rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase text-amber-400">Analyst Dossier</div>
          <h1 className="text-2xl font-bold text-slate-100">{profile.display_name}</h1>
          <p className="text-xs text-slate-400">
            {user?.email} · Level {profile.current_level} · {profile.total_points} pts · Role: {profile.role}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('quiz')}
            className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-amber-500/50"
          >
            Retake Quiz / Decision Profile
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">{statusMsg}</div>
      )}

      {/* Badges & Optional Social Sharing (FR-14, FR-35..FR-37) */}
      <div className="noir-folder rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-400" />
            Earned Badges ({badges.length})
          </h2>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(profile.share_enabled)}
              onChange={toggleSharing}
              className="accent-amber-500"
            />
            <span>Enable optional social result-card sharing (off by default)</span>
          </label>
        </div>

        {badges.length === 0 ? (
          <p className="text-xs text-slate-400">Complete cases or submit complex community scenarios to unlock badges.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {badges.map((ub) => (
              <div key={ub.id} className="space-y-2">
                <div className="rounded border border-slate-800 bg-slate-900/70 p-3 text-xs">
                  <div className="font-bold text-amber-300">{ub.badge?.name || ub.badge_id}</div>
                  <div className="text-slate-300">{ub.badge?.description}</div>
                </div>
                {profile.share_enabled && (
                  <ShareResultCard
                    displayName={profile.display_name}
                    badge={ub.badge}
                    level={profile.current_level}
                    shareEnabled={profile.share_enabled}
                    shareUrl={`${window.location.origin}/?share=${profile.id}:${ub.badge_id}`}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Privacy & Account Deletion (NFR-9, NFR-10) */}
      <div className="noir-folder rounded-xl p-6 border-red-900/40 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-red-300">
          <Shield className="h-4 w-4" />
          Data Privacy & Account Deletion (NFR-10)
        </div>
        <p className="text-xs text-slate-400">
          Deleting your account permanently removes your email, profile, attempt history, and badges. Any published community scenarios are anonymized.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-1.5 rounded border border-red-500/50 px-3 py-1.5 text-xs text-red-300 hover:bg-red-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete My Account & Data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDelete}
              className="rounded bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              Confirm Permanent Deletion
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
