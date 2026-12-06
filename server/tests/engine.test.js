import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { instantiateCasePayload } from '../src/engine/variator.js';
import {
  evaluatePlacementQuiz,
  computePsychProfile,
  computeAdaptiveTimer,
  resolveStageForPlayer
} from '../src/engine/adaptive.js';
import { gradeStrDraft, finalizeCaseAttempt } from '../src/engine/scorer.js';
import { validateAndSanitizeScenario, stripHtmlAndScripts } from '../src/security/sanitizer.js';

test('Placement quiz assigns bands and offers AML basics on low scores (FR-12a..c)', async () => {
  const { store } = createApp();
  const questions = await store.getQuizQuestions();

  const lowRes = evaluatePlacementQuiz({}, questions);
  assert.equal(lowRes.band, 'low');
  assert.equal(lowRes.offerBasics, true);
  assert.equal(lowRes.baseTimerSec, 720);

  const allCorrect = Object.fromEntries(questions.map((q) => [q.id, q.correct_index]));
  const highRes = evaluatePlacementQuiz(allCorrect, questions);
  assert.equal(highRes.band, 'high');
  assert.equal(highRes.offerBasics, false);
  assert.equal(highRes.baseTimerSec, 420);
});

test('Psychological profile and adaptive timer adjust pressure (SP-10..SP-12)', async () => {
  const { store } = createApp();
  const psychQuestions = await store.getPsychQuestions();
  const cautiousProfile = computePsychProfile({ p1: 2, p2: 2, p3: 1, p4: 1, p5: 1 }, psychQuestions);
  assert.ok(cautiousProfile.traits.caution_bias >= 2);

  const cautiousTimer = computeAdaptiveTimer('mid', cautiousProfile, {}, 2);
  const neutralTimer = computeAdaptiveTimer('mid', {}, {}, 2);
  assert.ok(cautiousTimer < neutralTimer, 'Cautious players face tighter timers (SP-11)');
});

test('Procedural variator interpolates variables and stage sanitizer hides answers (SP-30, FR-30)', async () => {
  const { store } = createApp();
  const level1 = await store.getCaseById('case-level-1');
  const instA = instantiateCasePayload(level1.case_payload, 101);
  const instB = instantiateCasePayload(level1.case_payload, 202);

  assert.ok(!instA.stages[0].narrative.includes('{{clientName}}'));
  assert.ok(!instB.stages[0].narrative.includes('{{companyName}}'));

  const sanitizedStage = resolveStageForPlayer(instA.stages[0], { traits: { authority_deference: 2 } }, {});
  assert.ok(sanitizedStage.narrative.includes('[Adaptive Twist]'));
  for (const opt of sanitizedStage.options) {
    assert.equal(opt.is_correct, undefined);
    assert.equal(opt.explanation, undefined);
  }
});

test('Overtime reduces points without failing automatically (FR-28) and grades STR (FR-12)', () => {
  const strScore = gradeStrDraft(
    {
      subject: 'Aurelia Meridian Holdings',
      typology: 'structuring_layering',
      totalAmount: '$142,000',
      narrative:
        'Structuring across four retail accounts under 10,000 sharing one mobile device IMEI swept into funnel hub then Aurelia Meridian.'
    },
    {
      required_keywords: ['structuring', '10,000', 'device', 'aurelia', 'funnel'],
      expected_typology: 'structuring_layering'
    }
  );
  assert.ok(strScore.scorePct >= 90);

  const overdueResult = finalizeCaseAttempt({
    attempt: {
      started_at: new Date(Date.now() - 800 * 1000).toISOString(),
      timer_limit_sec: 400,
      decisions: [
        { stage_id: 's1', option_id: 'o1', raw_points: 50, max_points: 50, clues_found: [], clues_missed: [] }
      ],
      clues_found: [],
      clues_missed: [],
      traps_triggered: [],
      story_flags: {}
    },
    caseRecord: { title: 'Test' },
    levelRecord: { level_number: 1, pass_threshold_pct: 70 },
    instantiatedPayload: { stages: [] },
    strDraft: null
  });
  assert.ok(overdueResult.overtimePenalty > 0);
  assert.ok(overdueResult.scorePct < 100);
});

test('PII scanner and XSS sanitizer block real personal data and script tags (FR-17, NFR-7)', () => {
  const cleaned = stripHtmlAndScripts('<script>alert(1)</script><b>Suspicious Wire</b>');
  assert.equal(cleaned, 'Suspicious Wire');

  const withPii = validateAndSanitizeScenario({
    title: 'Wire to john.doe@realbank.com',
    customerType: 'Retail Sole Proprietor',
    transactionBehavior: 'Transferred $45,000 across account 12345678901234',
    redFlags: 'Structuring and sudden offshore remittance',
    decisionTaken: 'escalate',
    explanation: 'Clear pattern of mismatched profile and rapid pass-through.'
  });
  assert.equal(withPii.valid, false);
  assert.equal(withPii.piiBlocked, true);
});

test('Full HTTP flow: register, quiz, level play, hints, community publish & auto-hide, share privacy', async (t) => {
  const { app } = createApp();
  const server = app.listen(0);
  t.after(() => server.close());

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  async function api(path, { method = 'GET', token, body } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  // 1. Register player
  const reg = await api('/auth/register', {
    method: 'POST',
    body: { email: 'alice@test.local', password: 'Password123!', displayName: 'Alice' }
  });
  assert.equal(reg.status, 201);
  const token = reg.data.token;
  const userId = reg.data.user.id;

  // 2. Start Level 1, request hint (uses 1 of 5 free hints), complete all 5 stages
  const start = await api('/cases/case-level-1/start', { method: 'POST', token });
  assert.equal(start.status, 201);
  const attemptId = start.data.attempt.id;

  const hintRes = await api(`/attempts/${attemptId}/hint`, { method: 'POST', token });
  assert.equal(hintRes.status, 200);
  assert.equal(hintRes.data.free_hints_remaining, 4);

  // Level 2 must remain locked before passing Level 1 (FR-6)
  const lockedL2 = await api('/cases/case-level-2/start', { method: 'POST', token });
  assert.equal(lockedL2.status, 403);

  // Answer all 5 stages
  let currentStage = start.data.stage;
  while (currentStage) {
    const preferred =
      currentStage.options.find((o) => o.action === 'request_info' || o.action === 'escalate') ||
      currentStage.options[0];
    const dec = await api(`/attempts/${attemptId}/decide`, {
      method: 'POST',
      token,
      body: { option_id: preferred.id }
    });
    assert.equal(dec.status, 200);
    assert.equal(dec.data.explanation, undefined, 'No explanation revealed mid-case (FR-30)');
    currentStage = dec.data.next_stage;
  }

  const done = await api(`/attempts/${attemptId}/complete`, { method: 'POST', token });
  assert.equal(done.status, 200);
  assert.ok(done.data.debrief.decisions.length === 5);

  // 3. Share card is OFF by default (FR-37)
  if (done.data.newly_awarded_badges.length > 0) {
    const badgeId = done.data.newly_awarded_badges[0].badge_id;
    const deniedShare = await api(`/share/${userId}/${badgeId}`);
    assert.equal(deniedShare.status, 403);
  }

  // 4. Community submission publishes directly (FR-18) and auto-hides after 3 unique reports (FR-19)
  const comm = await api('/community/scenarios', {
    method: 'POST',
    token,
    body: {
      title: 'Phantom Crypto OTC Desk',
      customerType: 'Newly formed software consultancy',
      transactionBehavior: 'Receives rapid peer-to-peer transfers and wires immediately offshore.',
      redFlags: 'Mismatch with declared business, sudden spikes, zero payroll.',
      decisionTaken: 'escalate',
      explanation: 'Rapid pass-through wires from unrelated individuals warrant EDD escalation.',
      difficulty: 'advanced',
      showCredit: true,
      crimeSteps: 3
    }
  });
  assert.equal(comm.status, 201);
  const commId = comm.data.scenario.id;

  // Report from 3 distinct users
  for (let i = 1; i <= 3; i += 1) {
    const rUser = await api('/auth/register', {
      method: 'POST',
      body: { email: `rep${i}@test.local`, password: 'Password123!', displayName: `Reporter${i}` }
    });
    const rep = await api(`/community/scenarios/${commId}/report`, {
      method: 'POST',
      token: rUser.data.token,
      body: { reason: 'Contains unrealistic amounts' }
    });
    assert.equal(rep.status, 201);
    if (i === 3) assert.equal(rep.data.auto_hidden, true);
  }
});
