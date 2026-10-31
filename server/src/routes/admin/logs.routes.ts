import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { requireAdmin } from '../../middleware/role.middleware.js';
import { listAuditLogs } from '../../services/audit.service.js';
import { sendSuccess } from '../../utils/response.js';

const router = Router();

router.get('/', authenticate, requireAdmin, async (req, res) => {
  const { limit, before, q, role } = req.query as Record<string, string | undefined>;
  return sendSuccess(res, await listAuditLogs({ limit: limit ? parseInt(limit, 10) : undefined, before, q, role }));
});

export default router;
