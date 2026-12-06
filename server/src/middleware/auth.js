/**
 * Bearer JWT authentication & RBAC middleware (FR-3).
 */

export function buildAuthMiddleware(store) {
  async function attachUser(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) return null;

    const user = await store.getUserFromToken(token);
    if (!user) return null;
    const profile = await store.getProfile(user.id);
    req.user = user;
    req.profile = profile;
    return { user, profile };
  }

  async function requireAuth(req, res, next) {
    try {
      const result = await attachUser(req);
      if (!result?.user || !result?.profile) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      return next();
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
  }

  async function optionalAuth(req, _res, next) {
    try {
      await attachUser(req);
    } catch {
      // Proceed as anonymous/guest
    }
    next();
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.profile || !allowedRoles.includes(req.profile.role)) {
        return res.status(403).json({ error: 'Insufficient permissions for this action.' });
      }
      return next();
    };
  }

  return { requireAuth, optionalAuth, requireRole };
}
