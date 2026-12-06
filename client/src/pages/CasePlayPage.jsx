import React, { useEffect, useState } from 'react';
import { Clock, CheckCircle2, XCircle, AlertTriangle, ChevronRight, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../state/AuthContext.jsx';
import { soundEngine } from '../audio/soundEngine.js';
import { BankTerminal } from '../components/bank-ui/BankTerminal.jsx';
import { EvidenceBoard } from '../components/case-board/EvidenceBoard.jsx';
import { GuidedStrForm } from '../components/str-form/GuidedStrForm.jsx';
import { ShareResultCard } from '../components/share-card/ShareResultCard.jsx';

function formatClock(sec) {
  const abs = Math.abs(sec);
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${sec < 0 ? '-' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CasePlayPage({ caseId, guestMode = false, onExit }) {
  const { token, profile, refreshProfile, guestState, saveGuestState } = useAuth();
  const [watchlist, setWatchlist] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [caseMeta, setCaseMeta] = useState(null);
  const [storyIntro, setStoryIntro] = useState(null);
  const [stage, setStage] = useState(null);
  const [guestStages, setGuestStages] = useState([]);
  const [guestStageIdx, setGuestStageIdx] = useState(0);
  const [guestDecisions, setGuestDecisions] = useState([]);
  const [guestSeed, setGuestSeed] = useState(null);

  const [pinnedIds, setPinnedIds] = useState([]);
  const [boardHistory, setBoardHistory] = useState([]);
  const [consequenceBanner, setConsequenceBanner] = useState('');
  const [strDraft, setStrDraft] = useState(null);
  const [hintText, setHintText] = useState('');
  const [hintLoading, setHintLoading] = useState(false);

  const [remainingSec, setRemainingSec] = useState(540);
  const [debrief, setDebrief] = useState(null);
  const [newBadges, setNewBadges] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  // Start or resume case + fetch watchlist
  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const wlRes = await apiRequest('/watchlist');
        if (mounted) setWatchlist(wlRes.watchlist || []);

        if (guestMode) {
          const gRes = await apiRequest(
            `/guest/level1?band=${encodeURIComponent(guestState.quiz_band || 'mid')}`
          );
          if (!mounted) return;
          setCaseMeta({ id: gRes.case_id, title: `${gRes.title} (Guest Mode)` });
          setGuestStages(gRes.stages || []);
          setGuestSeed(gRes.seed);
          setStage(gRes.stages?.[0] || null);
          setAttempt({
            started_at: new Date().toISOString(),
            timer_limit_sec: gRes.timer_limit_sec,
            total_stages: gRes.stages.length,
            current_stage_idx: 0
          });
          setRemainingSec(gRes.timer_limit_sec);
        } else {
          const startRes = await apiRequest(`/cases/${caseId}/start`, { method: 'POST', token });
          if (!mounted) return;
          setAttempt(startRes.attempt);
          setCaseMeta(startRes.case);
          setStoryIntro(startRes.story_intro || null);
          setStage(startRes.stage);
          const elapsed = Math.floor(
            (Date.now() - new Date(startRes.attempt.started_at).getTime()) / 1000
          );
          setRemainingSec(startRes.attempt.timer_limit_sec - elapsed);

          if (startRes.ready_to_complete) {
            const done = await apiRequest(`/attempts/${startRes.attempt.id}/complete`, {
              method: 'POST',
              token
            });
            setDebrief(done.debrief);
            setNewBadges(done.newly_awarded_badges || []);
          }
        }

        soundEngine.startAmbient();
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setBusy(false);
      }
    }
    init();
    return () => {
      mounted = false;
      soundEngine.stop();
    };
  }, [caseId, guestMode]);

  // Continuous timer across all scenes (FR-27, FR-28)
  useEffect(() => {
    if (!attempt || debrief) return undefined;
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000);
      const rem = attempt.timer_limit_sec - elapsed;
      setRemainingSec(rem);
      const ratio = rem / attempt.timer_limit_sec;
      soundEngine.setTension(ratio <= 0 ? 1 : 1 - Math.max(0, ratio));
    }, 1000);
    return () => clearInterval(id);
  }, [attempt, debrief]);

  function togglePin(id) {
    setPinnedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleRequestHint() {
    if (guestMode || !attempt?.id) return;
    setHintLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/attempts/${attempt.id}/hint`, { method: 'POST', token });
      setHintText(res.hint);
      await refreshProfile();
    } catch (err) {
      setError(err.message);
    } finally {
      setHintLoading(false);
    }
  }

  async function handleChooseOption(optionId) {
    setError('');
    soundEngine.playCue('alert');

    if (guestMode) {
      const nextDecisions = [
        ...guestDecisions,
        { stage_id: stage.stage_id, option_id: optionId, flagged_evidence_ids: pinnedIds }
      ];
      setGuestDecisions(nextDecisions);
      setPinnedIds([]);
      const nextIdx = guestStageIdx + 1;
      if (nextIdx < guestStages.length) {
        setGuestStageIdx(nextIdx);
        setStage(guestStages[nextIdx]);
        setConsequenceBanner('Decision logged in local dossier. Next stage loaded.');
      } else {
        const elapsed = Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000);
        const res = await apiRequest('/guest/level1/complete', {
          method: 'POST',
          body: {
            seed: guestSeed,
            decisions: nextDecisions,
            elapsed_sec: elapsed,
            timer_limit_sec: attempt.timer_limit_sec
          }
        });
        setDebrief(res.debriefSummary);
        saveGuestState({
          level1_best_score: Math.max(guestState.level1_best_score || 0, res.scorePct)
        });
        soundEngine.stop();
      }
      return;
    }

    try {
      const res = await apiRequest(`/attempts/${attempt.id}/decide`, {
        method: 'POST',
        token,
        body: {
          option_id: optionId,
          flagged_evidence_ids: pinnedIds,
          str_draft: strDraft
        }
      });

      setBoardHistory((prev) => [
        ...prev,
        { stageTitle: stage.title, consequence: res.story_consequence }
      ]);
      setConsequenceBanner(res.story_consequence);
      setPinnedIds([]);
      setHintText('');

      if (res.ready_to_complete) {
        const done = await apiRequest(`/attempts/${attempt.id}/complete`, {
          method: 'POST',
          token,
          body: { str_draft: strDraft }
        });
        setDebrief(done.debrief);
        setNewBadges(done.newly_awarded_badges || []);
        await refreshProfile();
        soundEngine.stop();
      } else {
        setStage(res.next_stage);
        setAttempt((prev) => ({ ...prev, current_stage_idx: res.current_stage_idx }));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  if (busy) {
    return <div className="py-16 text-center text-sm text-slate-400">Preparing encrypted case dossier...</div>;
  }

  if (error && !stage && !debrief) {
    return (
      <div className="mx-auto max-w-xl noir-folder rounded-xl p-6 space-y-4">
        <div className="text-red-300 text-sm">{error}</div>
        <button
          type="button"
          onClick={onExit}
          className="rounded border border-slate-700 px-4 py-2 text-xs text-slate-200"
        >
          Back to Casefiles
        </button>
      </div>
    );
  }

  // End-of-case Debrief Summary (FR-30)
  if (debrief) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="noir-folder rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono uppercase text-amber-400">Case Debrief & Audit Summary</div>
              <h1 className="text-2xl font-bold text-slate-100">{debrief.case_title}</h1>
            </div>
            <div className="text-right">
              <div
                className={`text-3xl font-extrabold ${
                  debrief.passed ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {debrief.score_pct}%
              </div>
              <div className="text-xs text-slate-400">
                {debrief.passed ? 'PASSED' : 'BELOW PASS THRESHOLD'} (Required: {debrief.pass_threshold_pct}%)
              </div>
            </div>
          </div>

          {debrief.overtime_penalty > 0 && (
            <div className="rounded border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
              Timer expired during investigation: -{debrief.overtime_penalty} overtime points applied (FR-28).
            </div>
          )}

          {debrief.story_outro && (
            <div className="rounded border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-200">
              <strong>{debrief.story_outro.speaker}:</strong> "{debrief.story_outro.line}"
            </div>
          )}

          {newBadges.length > 0 && (
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="text-xs font-bold uppercase text-amber-300">Badges Unlocked</div>
              <div className="flex flex-wrap gap-2">
                {newBadges.map((b) => (
                  <span
                    key={b.badge_id}
                    className="rounded-full border border-amber-500/50 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200"
                  >
                    {b.badge?.name || b.badge_id}
                  </span>
                ))}
              </div>
              {profile && (
                <div className="pt-2">
                  <ShareResultCard
                    displayName={profile.display_name}
                    badge={newBadges[0]?.badge}
                    level={profile.current_level}
                    shareEnabled={profile.share_enabled}
                    shareUrl={`${window.location.origin}/?share=${profile.id}:${newBadges[0]?.badge_id}`}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clues & Traps Summary */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="noir-folder rounded-lg p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase text-emerald-400">
              Red Flags Found ({debrief.clues_found?.length || 0})
            </h3>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
              {(debrief.clues_found || []).map((c, idx) => (
                <li key={idx}>{c.label}</li>
              ))}
              {(debrief.clues_found || []).length === 0 && <li className="list-none text-slate-500">None logged.</li>}
            </ul>
          </div>
          <div className="noir-folder rounded-lg p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase text-red-400">
              Missed Red Flags & Traps ({(debrief.clues_missed?.length || 0) + (debrief.traps_triggered?.length || 0)})
            </h3>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
              {(debrief.clues_missed || []).map((c, idx) => (
                <li key={`m-${idx}`}>Missed Clue: {c.label}</li>
              ))}
              {(debrief.traps_triggered || []).map((t, idx) => (
                <li key={`t-${idx}`} className="text-red-300">
                  Trap Triggered: {t.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Stage-by-Stage Reasoning */}
        <div className="noir-folder rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase text-slate-200">Stage-by-Stage Decisions & Reasoning</h3>
          {debrief.decisions.map((d, idx) => (
            <div key={idx} className="rounded border border-slate-800 bg-slate-900/70 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-100">{d.stage_title}</span>
                {d.is_correct ? (
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-red-400 font-semibold">
                    <XCircle className="h-3.5 w-3.5" /> Suboptimal
                  </span>
                )}
              </div>
              <div className="text-slate-300">
                <strong>Your choice:</strong> {d.chosen_label}
              </div>
              <div className="text-slate-400">{d.explanation}</div>
              {!d.is_correct && d.recommended_action && (
                <div className="text-amber-300">
                  <strong>Recommended:</strong> {d.recommended_action} — {d.recommended_reasoning}
                </div>
              )}
            </div>
          ))}
        </div>

        {debrief.str_evaluation && (
          <div className="noir-folder rounded-lg p-4 text-xs space-y-1">
            <div className="font-bold text-amber-300">
              Guided STR Evaluation: {debrief.str_evaluation.scorePct}%
            </div>
            <ul className="list-disc pl-4 text-slate-300">
              {debrief.str_evaluation.feedback.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-2 rounded bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Campaign Dossier
        </button>
      </div>
    );
  }

  const stageIdxDisplay = guestMode ? guestStageIdx + 1 : (attempt?.current_stage_idx || 0) + 1;
  const isOvertime = remainingSec <= 0;
  const hintLabel =
    !guestMode && profile
      ? profile.free_hints_remaining > 0
        ? `Use Free Hint (${profile.free_hints_remaining} left)`
        : `Buy Hint (15 pts · You have ${profile.total_points})`
      : null;

  return (
    <div
      className={`space-y-5 rounded-xl transition ${
        isOvertime
          ? 'ring-1 ring-red-500/50 bg-red-950/10 p-2'
          : remainingSec <= 90
          ? 'ring-1 ring-amber-500/30 p-2'
          : ''
      }`}
    >
      {/* Top Status & Continuous Timer Bar */}
      <div className="noir-folder rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
          >
            Exit
          </button>
          <div>
            <div className="text-sm font-bold text-slate-100">{caseMeta?.title}</div>
            <div className="text-[11px] font-mono text-slate-400">
              Stage {stageIdxDisplay} of {attempt?.total_stages || 5}
            </div>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 rounded border px-3 py-1.5 font-mono text-sm font-bold ${
            isOvertime
              ? 'border-red-500 bg-red-950/60 text-red-300 animate-pulse'
              : remainingSec <= 90
              ? 'border-amber-500 bg-amber-950/50 text-amber-300'
              : 'border-slate-700 bg-slate-900 text-emerald-300'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>{isOvertime ? `OVERTIME ${formatClock(remainingSec)}` : formatClock(remainingSec)}</span>
        </div>
      </div>

      {storyIntro && stageIdxDisplay === 1 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-950/15 px-4 py-3 text-xs text-amber-100">
          <strong className="text-amber-300">{storyIntro.speaker}:</strong> "{storyIntro.line}"
        </div>
      )}

      {consequenceBanner && (
        <div className="animate-fade-up rounded-lg border border-red-500/40 bg-red-950/25 px-4 py-3 text-xs text-red-100 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400 animate-pulse" />
          <span>
            <strong>Immediate Consequence:</strong> {consequenceBanner}
          </span>
        </div>
      )}

      {error && <div className="rounded border border-red-500/50 bg-red-950/40 p-3 text-xs text-red-200">{error}</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Main Investigation Column */}
        <div className="lg:col-span-2 space-y-5">
          {stage && (
            <div key={stage.stage_id} className="animate-fade-up noir-folder scanline-panel rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-amber-300">{stage.title}</h2>
                <span className="rounded border border-red-500/30 bg-red-950/30 px-2 py-0.5 font-mono text-[10px] uppercase text-red-300">
                  Active Inquiry
                </span>
              </div>
              <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">{stage.narrative}</p>
            </div>
          )}

          {stage && <BankTerminal bankScreen={stage.bank_screen} watchlist={watchlist} />}

          {stage?.requires_str_form && <GuidedStrForm value={strDraft} onChange={setStrDraft} />}

          {stage && (
            <div className="noir-folder rounded-xl p-5 space-y-3">
              <div className="text-xs font-mono uppercase text-slate-400">Analyst Action (FR-8)</div>
              <div className="space-y-2">
                {stage.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChooseOption(opt.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-900/80 px-4 py-3 text-left text-xs sm:text-sm text-slate-100 hover:border-amber-500 hover:bg-amber-500/10 transition"
                  >
                    <span>
                      <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                        {opt.action.replace('_', ' ')}
                      </span>
                      {opt.label}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Evidence Board & Hint System */}
        <div>
          {stage && (
            <EvidenceBoard
              evidenceItems={stage.evidence_items}
              pinnedIds={pinnedIds}
              onTogglePin={togglePin}
              boardHistory={boardHistory}
              hintText={hintText}
              onRequestHint={!guestMode && stage.has_hint ? handleRequestHint : null}
              hintLoading={hintLoading}
              hintLabel={hintLabel}
            />
          )}
        </div>
      </div>
    </div>
  );
}
