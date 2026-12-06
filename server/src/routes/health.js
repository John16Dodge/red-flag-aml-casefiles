import { Router } from 'express';

export function createHealthRouter(store) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'aml-analyst-server',
      storage_mode: store.mode,
      timestamp: new Date().toISOString()
    });
  });

  return router;
}
