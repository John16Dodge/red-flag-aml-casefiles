import { Router } from 'express';
import { stripHtmlAndScripts } from '../security/sanitizer.js';

export function createAuthRouter(store, { requireAuth, authLimiter }) {
  const router = Router();

  // Unified registration (MemoryStore in demo mode, or Supabase Admin createUser to avoid free-tier email rate limits)
  router.post('/auth/register', authLimiter, async (req, res) => {
    try {
      const displayName = stripHtmlAndScripts(req.body?.displayName || 'Analyst').slice(0, 40) || 'Analyst';
      if (store.mode === 'supabase') {
        const result = await store.registerSupabaseUser({
          email: req.body?.email,
          password: req.body?.password,
          displayName
        });
        await store.logEvent(result.user.id, 'user_registered', { mode: 'supabase' });
        return res.status(201).json(result);
      }

      const result = await store.registerLocalUser({
        email: req.body?.email,
        password: req.body?.password,
        displayName
      });
      await store.logEvent(result.user.id, 'user_registered', { mode: 'memory' });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.post('/auth/login', authLimiter, async (req, res) => {
    if (store.mode === 'supabase') {
      return res.status(400).json({ error: 'Use Supabase Auth client when SUPABASE_URL is configured.' });
    }
    try {
      const result = await store.loginLocalUser({
        email: req.body?.email,
        password: req.body?.password
      });
      return res.json(result);
    } catch (err) {
      return res.status(401).json({ error: err.message });
    }
  });

  router.post('/auth/reset-password', authLimiter, async (req, res) => {
    if (store.mode === 'supabase') {
      return res.status(400).json({ error: 'Use Supabase Auth resetPasswordForEmail on the client.' });
    }
    return res.json({
      ok: true,
      message: 'In local demo mode, password reset emails are simulated. Configure Supabase Auth for live email resets.'
    });
  });

  // Profile & account privacy controls (FR-35..37, NFR-9, NFR-10)
  router.get('/profile/me', requireAuth, async (req, res) => {
    const badges = await store.getUserBadges(req.user.id);
    res.json({
      user: { id: req.user.id, email: req.user.email },
      profile: req.profile,
      badges
    });
  });

  router.patch('/profile/me', requireAuth, async (req, res) => {
    const patch = {};
    if (typeof req.body?.display_name === 'string') {
      const clean = stripHtmlAndScripts(req.body.display_name).slice(0, 40);
      if (clean.length < 2) {
        return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
      }
      patch.display_name = clean;
    }
    if (typeof req.body?.share_enabled === 'boolean') {
      patch.share_enabled = req.body.share_enabled;
    }
    const updated = await store.updateProfile(req.user.id, patch);
    return res.json({ profile: updated });
  });

  router.delete('/profile/me', requireAuth, async (req, res) => {
    try {
      await store.deleteAccount(req.user.id);
      return res.json({ ok: true, message: 'Account and personal gameplay data deleted.' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  });

  return router;
}
