import React, { useEffect, useState } from 'react';
import { Lock, Play, RotateCcw, Flag, Sparkles, AlertCircle } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';

export function CampaignPage({ onStartCase, onStartGuestLevel1, onNavigate }) {
  const { token, isAuthenticated, guestState } = useAuth();
  const [levels, setLevels] = useState([]);
  const [extraCases, setExtraCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportingId, setReportingId] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const [campRes, casesRes] = await Promise.all([
        apiRequest('/campaign', { token }),
        apiRequest('/cases', { token })
      ]);
      setLevels(campRes.levels || []);
      setExtraCases((casesRes.cases || []).filter((c) => c.source !== 'official'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  async function handleReportSubmit(e) {
    e.preventDefault();
    if (!reportingId) return;
    try {
      const res = await apiRequest(`/community/scenarios/${reportingId}/report`, {
        method: 'POST',
        token,
        body: { reason: reportReason }
      });
      setReportFeedback(
        res.auto_hidden
          ? 'Report recorded. Threshold reached — scenario has been hidden pending moderator review.'
          : 'Report recorded. Thank you for keeping the case pool accurate.'
      );
      setReportingId(null);
      setReportReason('');
      await loadData();
    } catch (err) {
      setReportFeedback(err.message);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-400">Opening classified case archive...</div>;
  }

  return (
    <div className="space-y-8">
      <div className="noir-folder rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="text-xs font-mono uppercase tracking-wider text-red-400">
            Confidential Operation · Vanguard Meridian Bank
          </div>
          <h1 className="text-2xl font-bold text-slate-100">Six-Level Syndicate Investigation</h1>
          <p className="text-sm text-slate-300">
            Follow one continuous financial crime thriller from routine onboarding to the final sanctions showdown. Score at least the pass threshold on each level to unlock the next.
          </p>
        </div>
        {!isAuthenticated && (
          <div className="rounded border border-amber-500/40 bg-amber-950/20 p-3 text-xs text-amber-200 max-w-xs space-y-2">
            <div>
              <strong>Guest Mode:</strong> Play Level 1 locally. Register to unlock Levels 2–6, cloud saves, badges, and community scenarios.
            </div>
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="rounded bg-amber-500 px-3 py-1 font-bold text-slate-950 hover:bg-amber-400"
            >
              Sign In / Create Account
            </button>
          </div>
        )}
      </div>

      {error && <div className="rounded border border-red-500/50 bg-red-950/40 p-3 text-xs text-red-200">{error}</div>}
      {reportFeedback && (
        <div className="rounded border border-amber-500/50 bg-amber-950/30 p-3 text-xs text-amber-200">{reportFeedback}</div>
      )}

      {/* 6 Story Levels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {levels.map((lvl, idx) => {
          const best = isAuthenticated
            ? lvl.best_score_pct
            : lvl.level_number === 1
            ? guestState.level1_best_score
            : null;
          const retriesExhausted = isAuthenticated && lvl.attempts_used >= lvl.max_attempts;

          return (
            <div
              key={lvl.id}
              style={{ animationDelay: `${idx * 60}ms` }}
              className={`animate-fade-up noir-folder rounded-xl p-5 flex flex-col justify-between space-y-4 ${
                !lvl.unlocked
                  ? 'opacity-65'
                  : 'border-slate-700 hover:-translate-y-0.5 hover:border-amber-500/50'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span
                    className={`rounded border px-2 py-0.5 flex items-center gap-1.5 ${
                      lvl.unlocked
                        ? 'bg-red-500/15 border-red-500/40 text-red-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {lvl.unlocked && <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />}
                    LEVEL {lvl.level_number}
                  </span>
                  <span className="text-slate-400">Pass: {lvl.pass_threshold_pct}%</span>
                </div>
                <h2 className="text-lg font-bold text-slate-100">{lvl.title}</h2>
                <div className="text-xs font-semibold text-amber-400">{lvl.stage_focus}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{lvl.description}</p>
              </div>

              <div className="space-y-3 border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Best Score: {best !== null && best !== undefined ? `${best}%` : '—'}</span>
                  {isAuthenticated && (
                    <span>
                      Attempts: {lvl.attempts_used}/{lvl.max_attempts}
                    </span>
                  )}
                </div>

                {!lvl.unlocked ? (
                  <div className="flex items-center justify-center gap-1.5 rounded bg-slate-900 py-2 text-xs text-slate-500">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Score {lvl.level_number > 1 ? '70%+' : ''} on previous level</span>
                  </div>
                ) : !isAuthenticated ? (
                  <button
                    type="button"
                    onClick={onStartGuestLevel1}
                    className="w-full flex items-center justify-center gap-1.5 rounded bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Play Level 1 (Guest Mode)
                  </button>
                ) : retriesExhausted ? (
                  <div className="rounded border border-slate-700 bg-slate-900 py-2 text-center text-xs text-slate-400">
                    Max attempts reached (Best: {best}%)
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartCase(lvl.case_id)}
                    className="w-full flex items-center justify-center gap-1.5 rounded bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    {lvl.attempts_used > 0 ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{lvl.attempts_used > 0 ? 'Retry Casefile' : 'Open Casefile'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Community & Seasonal Pool (SP-31, SP-32) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            Community & Seasonal Case Pool
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="text-xs font-semibold text-amber-400 hover:underline"
          >
            + Submit Your Own Scenario
          </button>
        </div>

        {extraCases.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
            No community or seasonal scenarios published yet. Be the first analyst to submit one!
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {extraCases.map((c) => (
              <div key={c.id} className="noir-folder rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono uppercase text-amber-300">
                    {c.source} · {c.difficulty}
                  </span>
                  {c.credit_display_name && (
                    <span className="text-slate-400">By {c.credit_display_name}</span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-100">{c.title}</h3>
                <p className="text-xs text-slate-300">{c.summary}</p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!isAuthenticated}
                    onClick={() => onStartCase(c.id)}
                    className="flex-1 rounded bg-amber-500 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
                  >
                    {isAuthenticated ? 'Play Scenario' : 'Sign In to Play'}
                  </button>
                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => setReportingId(c.id)}
                      className="flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-xs text-slate-400 hover:border-red-500/50 hover:text-red-300"
                    >
                      <Flag className="h-3 w-3" />
                      Report
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {reportingId && (
          <form onSubmit={handleReportSubmit} className="noir-folder rounded-lg p-4 space-y-2 border-red-500/40">
            <div className="flex items-center gap-2 text-xs font-bold text-red-300">
              <AlertCircle className="h-4 w-4" />
              Report Published Scenario (Auto-hides after 3 unique player reports)
            </div>
            <input
              type="text"
              required
              minLength={5}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain the issue (e.g., personal info, broken logic, inappropriate content)..."
              className="w-full rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
            />
            <div className="flex gap-2">
              <button type="submit" className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">
                Submit Report
              </button>
              <button
                type="button"
                onClick={() => setReportingId(null)}
                className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
