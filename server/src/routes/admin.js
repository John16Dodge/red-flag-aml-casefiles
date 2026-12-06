import { Router } from 'express';
import { stripHtmlAndScripts } from '../security/sanitizer.js';

export function createAdminRouter(store, { requireAuth, requireRole }) {
  const router = Router();

  // Moderator & Administrator: review auto-hidden / reported scenarios (FR-3, FR-19)
  router.get('/admin/reports', requireAuth, requireRole('moderator', 'administrator'), async (_req, res) => {
    const flagged = await store.listFlaggedScenarios();
    res.json({ flagged });
  });

  router.post(
    '/admin/cases/:caseId/moderate',
    requireAuth,
    requireRole('moderator', 'administrator'),
    async (req, res) => {
      const action = req.body?.action;
      if (!['restore', 'retire'].includes(action)) {
        return res.status(400).json({ error: 'Action must be "restore" or "retire".' });
      }
      const patch =
        action === 'restore'
          ? { is_hidden: false, is_active: true, report_count: 0 }
          : { is_hidden: true, is_active: false };
      const updated = await store.updateCase(req.params.caseId, patch);
      if (!updated) return res.status(404).json({ error: 'Case not found.' });
      await store.resolveScenarioReports(req.params.caseId, action === 'restore' ? 'dismissed' : 'actioned');
      return res.json({ case: updated });
    }
  );

  // Administrator only: usage stats (FR-23)
  router.get('/admin/stats', requireAuth, requireRole('administrator'), async (_req, res) => {
    const stats = await store.getUsageStats();
    res.json({ stats });
  });

  // Administrator only: user & role management (FR-22)
  router.get('/admin/users', requireAuth, requireRole('administrator'), async (_req, res) => {
    const users = await store.listProfiles();
    res.json({ users });
  });

  router.patch('/admin/users/:userId/role', requireAuth, requireRole('administrator'), async (req, res) => {
    const role = req.body?.role;
    if (!['player', 'moderator', 'administrator'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const updated = await store.updateProfile(req.params.userId, { role });
    if (!updated) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user: updated });
  });

  // Administrator only: create/edit/retire cases & levels without redeploying (FR-21, SP-31, NFR-16)
  router.get('/admin/cases', requireAuth, requireRole('administrator'), async (_req, res) => {
    const cases = await store.listCases({ includeHidden: true, includeInactive: true });
    res.json({ cases });
  });

  router.post('/admin/cases', requireAuth, requireRole('administrator'), async (req, res) => {
    const { title, summary, source, difficulty, level_id, complexity_score, case_payload } = req.body || {};
    if (!title || !case_payload?.stages?.length) {
      return res.status(400).json({ error: 'Title and case_payload with at least one stage are required.' });
    }
    const created = await store.createCase({
      title: stripHtmlAndScripts(title),
      summary: stripHtmlAndScripts(summary || ''),
      source: ['official', 'seasonal', 'community'].includes(source) ? source : 'official',
      difficulty: ['beginner', 'standard', 'advanced', 'expert'].includes(difficulty) ? difficulty : 'standard',
      level_id: level_id || null,
      complexity_score: Number(complexity_score || 3),
      case_payload
    });
    return res.status(201).json({ case: created });
  });

  router.patch('/admin/cases/:caseId', requireAuth, requireRole('administrator'), async (req, res) => {
    const allowed = {};
    if (typeof req.body?.title === 'string') allowed.title = stripHtmlAndScripts(req.body.title);
    if (typeof req.body?.summary === 'string') allowed.summary = stripHtmlAndScripts(req.body.summary);
    if (typeof req.body?.is_active === 'boolean') allowed.is_active = req.body.is_active;
    if (typeof req.body?.is_hidden === 'boolean') allowed.is_hidden = req.body.is_hidden;
    if (req.body?.case_payload) allowed.case_payload = req.body.case_payload;
    const updated = await store.updateCase(req.params.caseId, allowed);
    if (!updated) return res.status(404).json({ error: 'Case not found.' });
    return res.json({ case: updated });
  });

  router.post('/admin/levels', requireAuth, requireRole('administrator'), async (req, res) => {
    const lvl = await store.upsertLevel(req.body || {});
    res.json({ level: lvl });
  });

  // Regular content backup export (NFR-15)
  router.get('/admin/backup', requireAuth, requireRole('administrator'), async (_req, res) => {
    const backup = await store.exportBackup();
    res.setHeader('Content-Disposition', 'attachment; filename="aml-casefiles-backup.json"');
    res.json(backup);
  });

  return router;
}
