/**
 * Placement quiz evaluation, psychological profile scoring, and adaptive gameplay engine.
 * Implements FR-12a..FR-12c, FR-25, FR-30, SP-5..SP-14, SP-28.
 */

const BASE_TIMER_BY_BAND = {
  low: 720,  // 12 minutes
  mid: 540,  // 9 minutes
  high: 420  // 7 minutes
};

export function evaluatePlacementQuiz(answers, quizQuestions) {
  let score = 0;
  const breakdown = quizQuestions.map((q) => {
    const chosen = Number(answers?.[q.id]);
    const isCorrect = chosen === q.correct_index;
    if (isCorrect) score += 1;
    return {
      id: q.id,
      prompt: q.prompt,
      chosen_index: Number.isNaN(chosen) ? null : chosen,
      correct_index: q.correct_index,
      is_correct: isCorrect,
      explanation: q.explanation
    };
  });

  const total = quizQuestions.length || 10;
  let band = 'mid';
  if (score <= 3) band = 'low';
  else if (score >= 8) band = 'high';

  return {
    score,
    total,
    band,
    offerBasics: band === 'low',
    baseTimerSec: BASE_TIMER_BY_BAND[band],
    breakdown
  };
}

export function computePsychProfile(responses, psychQuestions) {
  const traits = {
    caution_bias: 0,
    authority_deference: 0,
    speed_bias: 0,
    detail_focus: 0
  };

  for (const q of psychQuestions) {
    const chosenIdx = Number(responses?.[q.id]);
    const opt = q.options?.[chosenIdx];
    if (!opt?.traits) continue;
    for (const [trait, delta] of Object.entries(opt.traits)) {
      if (Object.prototype.hasOwnProperty.call(traits, trait)) {
        traits[trait] += Number(delta || 0);
      }
    }
  }

  let archetype = 'Balanced Analyst';
  let summary = 'You weigh speed, skepticism, and detail proportionally as cases evolve.';

  if (traits.authority_deference >= 2) {
    archetype = 'Protocol Deferrer';
    summary = 'You tend to respect senior requests quickly — expect story twists that test independent judgment.';
  } else if (traits.speed_bias >= 3) {
    archetype = 'Rapid Responder';
    summary = 'You move fast under SLAs — expect plausible false-clear traps designed to catch rushed reviews.';
  } else if (traits.caution_bias >= 3 || traits.detail_focus >= 3) {
    archetype = 'Methodical Investigator';
    summary = 'You dig deep into anomalies — expect tighter time pressure to sharpen your triage speed.';
  } else if (traits.authority_deference <= -2) {
    archetype = 'Independent Challenger';
    summary = 'You push back when facts feel wrong — expect high-stakes standoffs with entrenched insiders.';
  }

  return {
    traits,
    archetype,
    summary,
    disclaimer: 'Game adaptation profile only — not a psychological or clinical diagnosis.'
  };
}

/**
 * Computes adapted timer length (FR-12b, SP-10, SP-11, SP-13).
 * Cautious players get slightly tighter timers (-15%), fast players get slightly more trap complexity.
 */
export function computeAdaptiveTimer(quizBand = 'mid', psychProfile = {}, adaptiveState = {}, complexityScore = 3) {
  const base = BASE_TIMER_BY_BAND[quizBand] || BASE_TIMER_BY_BAND.mid;
  const traits = psychProfile?.traits || {};
  let multiplier = 1.0;

  if ((traits.caution_bias || 0) >= 2) {
    multiplier -= 0.15; // SP-11: cautious players face greater time pressure
  } else if ((traits.speed_bias || 0) >= 3) {
    multiplier += 0.05;
  }

  const recent = Array.isArray(adaptiveState?.recent_accuracy) ? adaptiveState.recent_accuracy : [];
  if (recent.length > 0) {
    const avg = recent.reduce((acc, v) => acc + v, 0) / recent.length;
    if (avg >= 90) multiplier -= 0.1;
    else if (avg < 65) multiplier += 0.1;
  }

  const complexityAdjustment = Math.max(0, complexityScore - 2) * 30;
  return Math.max(240, Math.round(base * multiplier + complexityAdjustment));
}

/**
 * Determines which adaptive twist/narrative modifier applies to a stage (FR-25, SP-12, SP-28).
 */
export function resolveStageForPlayer(stage, psychProfile = {}, storyFlags = {}) {
  const traits = psychProfile?.traits || {};
  let narrative = stage.narrative;

  if (stage.adaptive_twist) {
    const cond = stage.adaptive_twist.condition;
    const match =
      (cond === 'authority_deference_high' && (traits.authority_deference || 0) >= 1) ||
      (cond === 'speed_bias_high' && (traits.speed_bias || 0) >= 2) ||
      Boolean(storyFlags?.[cond]);

    if (match && stage.adaptive_twist.extra_note) {
      narrative = `${narrative}\n\n[Adaptive Twist] ${stage.adaptive_twist.extra_note}`;
    }
  }

  // Strip answer keys, explanations, trap tags, and clue is_red_flag markers (FR-30)
  return {
    stage_id: stage.stage_id,
    title: stage.title,
    narrative,
    requires_str_form: Boolean(stage.requires_str_form),
    bank_screen: stage.bank_screen || { documents: [], transactions: [] },
    evidence_items: (stage.clues || []).map((c) => ({ id: c.id, label: c.label })),
    has_hint: Boolean(stage.hint),
    options: (stage.options || []).map((o) => ({
      id: o.id,
      action: o.action,
      label: o.label
    }))
  };
}
