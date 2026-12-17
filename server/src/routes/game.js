import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { instantiateCasePayload } from '../engine/variator.js';
import {
  evaluatePlacementQuiz,
  computePsychProfile,
  computeAdaptiveTimer,
  resolveStageForPlayer
} from '../engine/adaptive.js';
import { evaluateStageDecision, finalizeCaseAttempt } from '../engine/scorer.js';

export function createGameRouter(store, { requireAuth, optionalAuth }) {
  const router = Router();

  // Fictional sanctions & PEP watchlist (FR-11)
  router.get('/watchlist', async (_req, res) => {
    const watchlist = await store.getWatchlist();
    res.json({ watchlist });
  });

  // Placement Quiz (FR-12a..FR-12c) — works for both authenticated players and guests
  router.get('/quiz', async (_req, res) => {
    const questions = await store.getQuizQuestions();
    const sanitized = questions.map(({ id, prompt, options }) => ({ id, prompt, options }));
    res.json({ questions: sanitized });
  });

  router.post('/quiz/submit', optionalAuth, async (req, res) => {
    const questions = await store.getQuizQuestions();
    const result = evaluatePlacementQuiz(req.body?.answers || {}, questions);

    if (req.user && req.profile) {
      await store.updateProfile(req.user.id, {
        quiz_score: result.score,
        quiz_band: result.band
      });
      await store.logEvent(req.user.id, 'quiz_completed', { score: result.score, band: result.band });
    }

    res.json(result);
  });

  // Psychological Profile (SP-5..SP-9)
  router.get('/psych-profile/questions', async (_req, res) => {
    const questions = await store.getPsychQuestions();
    const sanitized = questions.map((q) => ({
      id: q.id,
      dimension: q.dimension,
      prompt: q.prompt,
      options: q.options.map((o) => ({ label: o.label }))
    }));
    res.json({ questions: sanitized });
  });

  router.post('/psych-profile', optionalAuth, async (req, res) => {
    const questions = await store.getPsychQuestions();
    const computed = computePsychProfile(req.body?.responses || {}, questions);

    if (req.user && req.profile) {
      const mergedAdaptive = {
        ...(req.profile.adaptive_state || {}),
        caution_bias: computed.traits.caution_bias,
        authority_deference: computed.traits.authority_deference,
        speed_bias: computed.traits.speed_bias
      };
      await store.updateProfile(req.user.id, {
        psych_profile: computed,
        adaptive_state: mergedAdaptive
      });
    }

    res.json({ psych_profile: computed });
  });

  // Campaign overview: levels, unlock state (FR-6), best score & retry count (FR-29)
  router.get('/campaign', optionalAuth, async (req, res) => {
    const [levels, cases] = await Promise.all([store.getLevels(false), store.listCases()]);
    const attempts = req.user ? await store.listAttemptsForUser(req.user.id) : [];

    const enrichedLevels = levels.map((lvl) => {
      const levelCase = cases.find((c) => c.level_id === lvl.id || c.level_number === lvl.level_number);
      const caseAttempts = levelCase ? attempts.filter((a) => a.case_id === levelCase.id) : [];
      const completed = caseAttempts.filter((a) => a.status === 'completed');
      const bestScore = completed.length > 0 ? Math.max(...completed.map((a) => a.score_pct || 0)) : null;
      const unlocked = req.profile
        ? lvl.level_number <= (req.profile.current_level || 1)
        : lvl.level_number === 1;

      return {
        ...lvl,
        case_id: levelCase?.id || null,
        case_title: levelCase?.title || lvl.title,
        difficulty: levelCase?.difficulty || 'standard',
        unlocked,
        attempts_used: completed.length,
        max_attempts: 3,
        best_score_pct: bestScore
      };
    });

    res.json({ levels: enrichedLevels });
  });

  // Safe case catalog (official + community + seasonal) — omits answer payloads (FR-30)
  router.get('/cases', async (_req, res) => {
    const cases = await store.listCases({ includeHidden: false, includeInactive: false });
    const safeCases = cases.map((c) => ({
      id: c.id,
      level_id: c.level_id,
      level_number: c.level_number || null,
      source: c.source,
      title: c.title,
      summary: c.summary,
      difficulty: c.difficulty,
      complexity_score: c.complexity_score,
      credit_display_name: c.show_credit ? c.credit_display_name : null,
      report_count: c.report_count || 0,
      created_at: c.created_at
    }));
    res.json({ cases: safeCases });
  });

  async function resolveLevel1Case() {
    const [levels, cases] = await Promise.all([store.getLevels(false), store.listCases()]);
    const level1 = levels.find((l) => l.level_number === 1) || null;
    const level1Case =
      cases.find(
        (c) =>
          (level1 && c.level_id === level1.id) ||
          c.level_number === 1 ||
          c.id === 'case-level-1'
      ) || null;
    return { level1, level1Case };
  }

  // Limited Guest Mode for Level 1 (FR-4) — no DB persistence, progress saved locally in client
  router.get('/guest/level1', async (req, res) => {
    const { level1Case } = await resolveLevel1Case();
    if (!level1Case) return res.status(404).json({ error: 'Level 1 case unavailable.' });

    const seed = Number(req.query.seed) || crypto.randomInt(10000, 999999);
    const instantiated = instantiateCasePayload(level1Case.case_payload, seed);
    const quizBand = ['low', 'mid', 'high'].includes(req.query.band) ? req.query.band : 'mid';
    const timerLimitSec = computeAdaptiveTimer(quizBand, {}, {}, level1Case.complexity_score);

    res.json({
      case_id: level1Case.id,
      title: level1Case.title,
      seed,
      timer_limit_sec: timerLimitSec,
      stages: instantiated.stages.map((s) => resolveStageForPlayer(s, {}, {}))
    });
  });

  router.post('/guest/level1/complete', async (req, res) => {
    const { seed, decisions = [], elapsed_sec = 60, timer_limit_sec = 540 } = req.body || {};
    const { level1, level1Case } = await resolveLevel1Case();
    if (!level1Case) return res.status(404).json({ error: 'Level 1 case unavailable.' });

    const instantiated = instantiateCasePayload(level1Case.case_payload, Number(seed) || 424242);
    const evaluatedDecisions = [];
    const cluesFound = [];
    const cluesMissed = [];
    const trapsTriggered = [];

    for (const d of decisions) {
      const stage = instantiated.stages.find((s) => s.stage_id === d.stage_id);
      if (!stage) continue;
      const ev = evaluateStageDecision(stage, d.option_id, d.flagged_evidence_ids || []);
      if (ev.error) continue;
      cluesFound.push(...ev.cluesFound);
      cluesMissed.push(...ev.cluesMissed);
      if (ev.trapTriggered) trapsTriggered.push(ev.trapTriggered);
      evaluatedDecisions.push({
        stage_id: stage.stage_id,
        option_id: d.option_id,
        raw_points: ev.rawPoints,
        max_points: ev.maxStagePoints,
        clues_found: ev.cluesFound,
        clues_missed: ev.cluesMissed,
        trap_triggered: ev.trapTriggered,
        wrongful_escalation: ev.wrongfulEscalation
      });
    }

    const fakeStartedAt = new Date(Date.now() - Math.max(1, Number(elapsed_sec)) * 1000).toISOString();
    const result = finalizeCaseAttempt({
      attempt: {
        started_at: fakeStartedAt,
        timer_limit_sec: Number(timer_limit_sec) || 540,
        decisions: evaluatedDecisions,
        clues_found: cluesFound,
        clues_missed: cluesMissed,
        traps_triggered: trapsTriggered,
        story_flags: {}
      },
      caseRecord: level1Case,
      levelRecord: level1,
      instantiatedPayload: instantiated,
      strDraft: null
    });

    res.json({ guest_mode: true, ...result });
  });

  // Start an authenticated case attempt (FR-6, FR-24..FR-30)
  router.post('/cases/:caseId/start', requireAuth, async (req, res) => {
    const targetCase = await store.getCaseById(req.params.caseId);
    if (!targetCase || !targetCase.is_active || targetCase.is_hidden) {
      return res.status(404).json({ error: 'Case not found or unavailable.' });
    }

    const levels = await store.getLevels(false);
    const levelRecord = levels.find(
      (l) => l.id === targetCase.level_id || l.level_number === targetCase.level_number
    );

    if (levelRecord && levelRecord.level_number > (req.profile.current_level || 1)) {
      return res.status(403).json({
        error: `Level ${levelRecord.level_number} is locked. Score at least 70% on Level ${levelRecord.level_number - 1} first.`
      });
    }

    const priorAttempts = await store.listAttemptsForUser(req.user.id, targetCase.id);
    const inProgress = priorAttempts.find((a) => a.status === 'in_progress');
    if (inProgress) {
      const instantiated = instantiateCasePayload(targetCase.case_payload, inProgress.seed);
      const currentStage = instantiated.stages[inProgress.current_stage_idx];
      return res.json({
        resumed: true,
        attempt: {
          id: inProgress.id,
          attempt_number: inProgress.attempt_number,
          started_at: inProgress.started_at,
          timer_limit_sec: inProgress.timer_limit_sec,
          current_stage_idx: inProgress.current_stage_idx,
          total_stages: instantiated.stages.length,
          hints_used: inProgress.hints_used
        },
        case: { id: targetCase.id, title: targetCase.title, source: targetCase.source },
        stage: currentStage
          ? resolveStageForPlayer(currentStage, req.profile.psych_profile, inProgress.story_flags)
          : null,
        ready_to_complete: !currentStage
      });
    }

    const completedCount = priorAttempts.filter((a) => a.status === 'completed').length;
    if (targetCase.source === 'official' && completedCount >= 3) {
      return res.status(400).json({
        error: 'Retry limit reached: you may retry a completed level up to two times (3 total attempts).'
      });
    }

    const seed = crypto.randomInt(100000, 99999999);
    const instantiated = instantiateCasePayload(targetCase.case_payload, seed);
    const timerLimitSec = computeAdaptiveTimer(
      req.profile.quiz_band || 'mid',
      req.profile.psych_profile || {},
      req.profile.adaptive_state || {},
      targetCase.complexity_score || 3
    );

    const attempt = await store.createAttempt({
      user_id: req.user.id,
      case_id: targetCase.id,
      attempt_number: Math.min(3, completedCount + 1),
      status: 'in_progress',
      seed,
      timer_limit_sec: timerLimitSec,
      started_at: new Date().toISOString(),
      current_stage_idx: 0,
      decisions: [],
      story_flags: {},
      clues_found: [],
      clues_missed: [],
      traps_triggered: [],
      hints_used: 0
    });

    await store.logEvent(req.user.id, 'case_started', { case_id: targetCase.id });

    return res.status(201).json({
      resumed: false,
      attempt: {
        id: attempt.id,
        attempt_number: attempt.attempt_number,
        started_at: attempt.started_at,
        timer_limit_sec: attempt.timer_limit_sec,
        current_stage_idx: 0,
        total_stages: instantiated.stages.length,
        hints_used: 0
      },
      case: { id: targetCase.id, title: targetCase.title, source: targetCase.source },
      story_intro: levelRecord?.story_intro || null,
      stage: resolveStageForPlayer(instantiated.stages[0], req.profile.psych_profile, {})
    });
  });

  // Request a nudge hint (FR-32..FR-34)
  router.post('/attempts/:attemptId/hint', requireAuth, async (req, res) => {
    const attempt = await store.getAttemptById(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(400).json({ error: 'Case attempt is already completed.' });
    }

    const targetCase = await store.getCaseById(attempt.case_id);
    const instantiated = instantiateCasePayload(targetCase.case_payload, attempt.seed);
    const stage = instantiated.stages[attempt.current_stage_idx];
    if (!stage?.hint) {
      return res.status(404).json({ error: 'No hint available for this stage.' });
    }

    const freeRemaining = req.profile.free_hints_remaining || 0;
    const totalPoints = req.profile.total_points || 0;

    if (freeRemaining > 0) {
      await store.updateProfile(req.user.id, { free_hints_remaining: freeRemaining - 1 });
    } else if (totalPoints >= env.hintPointCost) {
      await store.updateProfile(req.user.id, { total_points: totalPoints - env.hintPointCost });
    } else {
      return res.status(402).json({
        error: `No free hints left and you need ${env.hintPointCost} earned points to purchase a hint.`
      });
    }

    await store.updateAttempt(attempt.id, { hints_used: (attempt.hints_used || 0) + 1 });
    const updatedProfile = await store.getProfile(req.user.id);

    return res.json({
      hint: stage.hint,
      free_hints_remaining: updatedProfile.free_hints_remaining,
      total_points: updatedProfile.total_points
    });
  });

  // Submit stage decision — deferred explanation (FR-30, FR-31)
  router.post('/attempts/:attemptId/decide', requireAuth, async (req, res) => {
    const attempt = await store.getAttemptById(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status !== 'in_progress') {
      return res.status(400).json({ error: 'Attempt already completed.' });
    }

    const targetCase = await store.getCaseById(attempt.case_id);
    const instantiated = instantiateCasePayload(targetCase.case_payload, attempt.seed);
    const stage = instantiated.stages[attempt.current_stage_idx];
    if (!stage) {
      return res.status(400).json({ error: 'All stages already answered; call /complete.' });
    }

    const evalRes = evaluateStageDecision(stage, req.body?.option_id, req.body?.flagged_evidence_ids || []);
    if (evalRes.error) {
      return res.status(400).json({ error: evalRes.error });
    }

    const updatedDecisions = [
      ...(attempt.decisions || []),
      {
        stage_id: stage.stage_id,
        option_id: req.body.option_id,
        raw_points: evalRes.rawPoints,
        max_points: evalRes.maxStagePoints,
        clues_found: evalRes.cluesFound,
        clues_missed: evalRes.cluesMissed,
        trap_triggered: evalRes.trapTriggered,
        wrongful_escalation: evalRes.wrongfulEscalation
      }
    ];
    const updatedFlags = { ...(attempt.story_flags || {}), ...evalRes.storyFlagsDelta };
    const updatedCluesFound = [...(attempt.clues_found || []), ...evalRes.cluesFound];
    const updatedCluesMissed = [...(attempt.clues_missed || []), ...evalRes.cluesMissed];
    const updatedTraps = evalRes.trapTriggered
      ? [...(attempt.traps_triggered || []), evalRes.trapTriggered]
      : attempt.traps_triggered || [];

    const nextIdx = attempt.current_stage_idx + 1;
    const nextStageRaw = instantiated.stages[nextIdx] || null;

    await store.updateAttempt(attempt.id, {
      current_stage_idx: nextIdx,
      decisions: updatedDecisions,
      story_flags: updatedFlags,
      clues_found: updatedCluesFound,
      clues_missed: updatedCluesMissed,
      traps_triggered: updatedTraps,
      str_draft: req.body?.str_draft || attempt.str_draft || null
    });

    // Return story consequence ONLY — never reveal correctness or reasoning until debrief (FR-30, FR-31)
    return res.json({
      story_consequence: evalRes.consequence,
      current_stage_idx: nextIdx,
      total_stages: instantiated.stages.length,
      ready_to_complete: !nextStageRaw,
      next_stage: nextStageRaw
        ? resolveStageForPlayer(nextStageRaw, req.profile.psych_profile, updatedFlags)
        : null
    });
  });

  // Complete attempt & return full debrief (FR-6, FR-12, FR-28, FR-30, SP-13, SP-14)
  router.post('/attempts/:attemptId/complete', requireAuth, async (req, res) => {
    const attempt = await store.getAttemptById(req.params.attemptId);
    if (!attempt || attempt.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }
    if (attempt.status === 'completed') {
      return res.json({ already_completed: true, debrief: attempt.debrief_summary });
    }

    const targetCase = await store.getCaseById(attempt.case_id);
    const levels = await store.getLevels(false);
    const levelRecord = levels.find(
      (l) => l.id === targetCase.level_id || l.level_number === targetCase.level_number
    );
    const instantiated = instantiateCasePayload(targetCase.case_payload, attempt.seed);
    const strDraft = req.body?.str_draft || attempt.str_draft || null;

    const result = finalizeCaseAttempt({
      attempt,
      caseRecord: targetCase,
      levelRecord,
      instantiatedPayload: instantiated,
      strDraft
    });

    await store.updateAttempt(attempt.id, {
      status: 'completed',
      completed_at: new Date().toISOString(),
      str_draft: strDraft,
      score_pct: result.scorePct,
      points_earned: result.pointsEarned,
      debrief_summary: result.debriefSummary
    });

    // Update profile points, level unlock, and adaptive_state (SP-13)
    const prevAdaptive = req.profile.adaptive_state || {};
    const recent = [...(prevAdaptive.recent_accuracy || []), result.scorePct].slice(-5);
    const nextLevel =
      result.passed && levelRecord?.level_number
        ? Math.max(req.profile.current_level || 1, Math.min(6, levelRecord.level_number + 1))
        : req.profile.current_level || 1;

    await store.updateProfile(req.user.id, {
      current_level: nextLevel,
      total_points: (req.profile.total_points || 0) + result.pointsEarned,
      adaptive_state: {
        ...prevAdaptive,
        recent_accuracy: recent,
        missed_red_flags_total: (prevAdaptive.missed_red_flags_total || 0) + (attempt.clues_missed?.length || 0)
      }
    });

    const newlyAwardedBadges = [];
    for (const badgeId of result.badgesToAward) {
      const awarded = await store.awardBadge(req.user.id, badgeId, targetCase.id);
      if (awarded) newlyAwardedBadges.push(awarded);
    }

    await store.logEvent(req.user.id, 'case_completed', {
      case_id: targetCase.id,
      score_pct: result.scorePct,
      passed: result.passed
    });

    return res.json({
      score_pct: result.scorePct,
      points_earned: result.pointsEarned,
      passed: result.passed,
      unlocked_level: nextLevel,
      newly_awarded_badges: newlyAwardedBadges,
      debrief: result.debriefSummary
    });
  });

  // Public opt-in result card endpoint (FR-35..FR-37)
  // Exposes ONLY display_name, badge, and level — never email or psych profile.
  router.get('/share/:userId/:badgeId', async (req, res) => {
    const profile = await store.getProfile(req.params.userId);
    if (!profile || !profile.share_enabled) {
      return res.status(403).json({ error: 'Sharing is disabled by this player.' });
    }
    const badges = await store.getUserBadges(req.params.userId);
    const match = badges.find((b) => b.badge_id === req.params.badgeId);
    if (!match) {
      return res.status(404).json({ error: 'Result badge not found.' });
    }
    return res.json({
      display_name: profile.display_name,
      level: profile.current_level,
      badge: match.badge
        ? { id: match.badge.id, name: match.badge.name, description: match.badge.description }
        : { id: match.badge_id }
    });
  });

  return router;
}
