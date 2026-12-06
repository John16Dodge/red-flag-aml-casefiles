import { Router } from 'express';
import { env } from '../config/env.js';
import { validateAndSanitizeScenario, stripHtmlAndScripts } from '../security/sanitizer.js';
import { buildCommunityCasePayload } from '../engine/communityBuilder.js';

export function createCommunityRouter(store, { requireAuth, submissionLimiter }) {
  const router = Router();

  // Direct publishing of validated & PII-scanned community scenarios (FR-16..FR-18, FR-20, NFR-7)
  router.post('/community/scenarios', requireAuth, submissionLimiter, async (req, res) => {
    const validation = validateAndSanitizeScenario(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors,
        pii_blocked: validation.piiBlocked
      });
    }

    const { sanitized } = validation;
    const { badgesEarned, complexityScore, casePayload } = buildCommunityCasePayload(
      sanitized,
      req.profile.display_name
    );

    const createdCase = await store.createCase({
      level_id: null,
      source: 'community',
      author_id: req.user.id,
      credit_display_name: sanitized.showCredit ? req.profile.display_name : null,
      show_credit: sanitized.showCredit,
      title: sanitized.title,
      summary: `${sanitized.customerType} — ${sanitized.transactionBehavior.slice(0, 120)}`,
      difficulty: sanitized.difficulty,
      complexity_score: complexityScore,
      is_active: true,
      is_hidden: false,
      report_count: 0,
      case_payload: casePayload
    });

    const awardedBadges = [];
    for (const badgeId of badgesEarned) {
      const b = await store.awardBadge(req.user.id, badgeId, createdCase.id);
      if (b) awardedBadges.push(b);
    }

    await store.logEvent(req.user.id, 'community_scenario_published', { case_id: createdCase.id });

    return res.status(201).json({
      scenario: {
        id: createdCase.id,
        title: createdCase.title,
        difficulty: createdCase.difficulty,
        credit_display_name: createdCase.show_credit ? createdCase.credit_display_name : null
      },
      awarded_badges: awardedBadges
    });
  });

  // Report a published scenario — auto-hides at threshold (FR-19)
  router.post('/community/scenarios/:caseId/report', requireAuth, submissionLimiter, async (req, res) => {
    const reason = stripHtmlAndScripts(req.body?.reason || '');
    if (reason.length < 5 || reason.length > 500) {
      return res.status(400).json({ error: 'Report reason must be between 5 and 500 characters.' });
    }

    try {
      const outcome = await store.addScenarioReport({
        caseId: req.params.caseId,
        reporterId: req.user.id,
        reason,
        hideThreshold: env.reportHideThreshold
      });
      return res.status(201).json({
        ok: true,
        report_count: outcome.reportCount,
        auto_hidden: outcome.autoHidden
      });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  return router;
}
