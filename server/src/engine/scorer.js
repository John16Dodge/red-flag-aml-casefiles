/**
 * Authoritative scoring, STR grading, timer penalty, badge awarding, and deferred debrief generator.
 * Implements FR-6, FR-9..FR-15, FR-27..FR-31, SP-14.
 */

export function evaluateStageDecision(stage, optionId, flaggedEvidenceIds = []) {
  const option = (stage.options || []).find((o) => o.id === optionId);
  if (!option) {
    return { error: 'Invalid decision option for this stage.' };
  }

  const stageClues = stage.clues || [];
  const redFlags = stageClues.filter((c) => c.is_red_flag);
  const flaggedSet = new Set(Array.isArray(flaggedEvidenceIds) ? flaggedEvidenceIds : []);

  const cluesFound = [];
  const cluesMissed = [];

  for (const rf of redFlags) {
    if (flaggedSet.has(rf.id) || option.is_correct) {
      cluesFound.push(rf);
    } else {
      cluesMissed.push(rf);
    }
  }

  if (option.missed_clue) {
    const explicitlyMissed = stageClues.find((c) => c.id === option.missed_clue);
    if (explicitlyMissed && !cluesMissed.some((m) => m.id === explicitlyMissed.id)) {
      cluesMissed.push(explicitlyMissed);
    }
  }

  const trapTriggered = option.triggered_trap
    ? (stage.traps || []).find((t) => t.id === option.triggered_trap) || {
        id: option.triggered_trap,
        label: 'Triggered compliance trap'
      }
    : null;

  // Penalize missed red flags and wrongful escalations (FR-10)
  const missedRedFlagPenalty = !option.is_correct ? cluesMissed.length * 5 : 0;
  const wrongfulEscalationPenalty = option.wrongful_escalation ? 10 : 0;
  const rawPoints = Number(option.points || 0) - missedRedFlagPenalty - wrongfulEscalationPenalty;
  const maxStagePoints = Math.max(...(stage.options || []).map((o) => Number(o.points || 0)), 25);

  return {
    option,
    rawPoints,
    maxStagePoints,
    cluesFound,
    cluesMissed,
    trapTriggered,
    wrongfulEscalation: Boolean(option.wrongful_escalation),
    storyFlagsDelta: option.sets_flag || {},
    consequence: option.consequence || 'Your decision is logged in the case file.'
  };
}

/**
 * Evaluates a guided STR drafting form (FR-12).
 */
export function gradeStrDraft(strDraft, rubric = {}) {
  if (!strDraft || typeof strDraft !== 'object') {
    return { scorePct: 0, bonusPoints: 0, feedback: ['No STR draft submitted.'] };
  }

  const subject = String(strDraft.subject || '').trim();
  const typology = String(strDraft.typology || '').trim();
  const amount = String(strDraft.totalAmount || '').trim();
  const narrative = String(strDraft.narrative || '').trim().toLowerCase();
  const feedback = [];
  let score = 0;

  if (subject.length >= 3) {
    score += 15;
  } else {
    feedback.push('Missing clear subject/entity identification.');
  }

  if (typology.length >= 3) {
    score += 15;
    if (rubric.expected_typology && typology === rubric.expected_typology) {
      score += 10;
    }
  } else {
    feedback.push('Missing primary AML typology classification.');
  }

  if (amount.length >= 2 && /\d/.test(amount)) {
    score += 15;
  } else {
    feedback.push('Include specific monetary amounts involved.');
  }

  if (narrative.length >= 60) {
    score += 15;
  } else {
    feedback.push('STR narrative is too brief — explain who, what, when, and why.');
  }

  const keywords = Array.isArray(rubric.required_keywords) ? rubric.required_keywords : [];
  if (keywords.length > 0) {
    const matched = keywords.filter((kw) => narrative.includes(String(kw).toLowerCase()));
    const kwPoints = Math.round((matched.length / keywords.length) * 30);
    score += kwPoints;
    const missing = keywords.filter((kw) => !narrative.includes(String(kw).toLowerCase()));
    if (missing.length > 0) {
      feedback.push(`Key facts missing from STR narrative: ${missing.join(', ')}.`);
    }
  } else {
    score += narrative.length >= 100 ? 30 : 15;
  }

  const clamped = Math.min(100, Math.max(0, score));
  const bonusPoints = Math.round((clamped / 100) * 30);

  return {
    scorePct: clamped,
    bonusPoints,
    feedback: feedback.length ? feedback : ['Strong, factual STR narrative ready for FIU submission.']
  };
}

/**
 * Computes final case score, overtime penalty (FR-28), badges (FR-14, SP-14), and full debrief (FR-30).
 */
export function finalizeCaseAttempt({
  attempt,
  caseRecord,
  levelRecord,
  instantiatedPayload,
  strDraft,
  now = new Date()
}) {
  const startedMs = new Date(attempt.started_at).getTime();
  const elapsedSec = Math.max(1, Math.round((now.getTime() - startedMs) / 1000));
  const overtimeSec = Math.max(0, elapsedSec - attempt.timer_limit_sec);
  // Continuous timer expiry reduces points without auto-failing (FR-28)
  const overtimePenalty = overtimeSec > 0 ? Math.min(20, Math.ceil(overtimeSec / 30) * 2) : 0;

  const decisions = Array.isArray(attempt.decisions) ? attempt.decisions : [];
  let earnedDecisionPoints = 0;
  let maxDecisionPoints = 0;

  for (const d of decisions) {
    earnedDecisionPoints += Number(d.raw_points || 0);
    maxDecisionPoints += Number(d.max_points || 25);
  }

  const stages = instantiatedPayload?.stages || [];
  const strStage = stages.find((s) => s.requires_str_form);
  let strEvaluation = null;
  let strMax = 0;
  let strEarned = 0;

  if (strStage || strDraft) {
    strEvaluation = gradeStrDraft(strDraft, strStage?.str_rubric || {});
    strMax = 30;
    strEarned = strEvaluation.bonusPoints;
  }

  const totalMax = Math.max(1, maxDecisionPoints + strMax);
  const netPoints = Math.max(0, earnedDecisionPoints + strEarned - overtimePenalty);
  const scorePct = Math.min(100, Math.max(0, Math.round((netPoints / totalMax) * 100)));
  const passThreshold = levelRecord?.pass_threshold_pct || 70;
  const passed = scorePct >= passThreshold;

  // Build full end-of-case debrief (FR-30)
  const decisionBreakdown = decisions.map((d) => {
    const stage = stages.find((s) => s.stage_id === d.stage_id);
    const chosenOpt = stage?.options?.find((o) => o.id === d.option_id);
    const bestOpt = stage?.options?.find((o) => o.is_correct);
    return {
      stage_id: d.stage_id,
      stage_title: stage?.title || d.stage_id,
      chosen_label: chosenOpt?.label || d.option_id,
      is_correct: Boolean(chosenOpt?.is_correct),
      explanation: chosenOpt?.explanation || '',
      recommended_action: bestOpt?.label || '',
      recommended_reasoning: bestOpt?.explanation || '',
      clues_found: d.clues_found || [],
      clues_missed: d.clues_missed || [],
      trap_triggered: d.trap_triggered || null,
      wrongful_escalation: Boolean(d.wrongful_escalation)
    };
  });

  // Determine badges earned (FR-14, SP-14)
  const badgesToAward = [];
  const totalTraps = (attempt.traps_triggered || []).length;
  const totalMissedClues = (attempt.clues_missed || []).length;

  if (passed && levelRecord?.level_number) {
    badgesToAward.push(`level-${levelRecord.level_number}-clear`);
  }
  if (totalMissedClues === 0 && totalTraps === 0 && scorePct >= 80) {
    badgesToAward.push('sharp-eye');
  }
  if (attempt.story_flags?.hard_to_pressure) {
    badgesToAward.push('hard-to-pressure');
  }
  if (overtimeSec === 0 && elapsedSec <= attempt.timer_limit_sec * 0.75 && scorePct >= 85) {
    badgesToAward.push('calm-under-clock');
  }
  if (strEvaluation && strEvaluation.scorePct >= 90) {
    badgesToAward.push('precision-filer');
  }

  return {
    elapsedSec,
    overtimeSec,
    overtimePenalty,
    scorePct,
    pointsEarned: netPoints,
    passed,
    passThreshold,
    strEvaluation,
    badgesToAward: [...new Set(badgesToAward)],
    debriefSummary: {
      case_title: caseRecord.title,
      score_pct: scorePct,
      passed,
      pass_threshold_pct: passThreshold,
      elapsed_sec: elapsedSec,
      timer_limit_sec: attempt.timer_limit_sec,
      overtime_penalty: overtimePenalty,
      clues_found: attempt.clues_found || [],
      clues_missed: attempt.clues_missed || [],
      traps_triggered: attempt.traps_triggered || [],
      str_evaluation: strEvaluation,
      decisions: decisionBreakdown,
      story_outro: levelRecord?.story_outro || null
    }
  };
}
