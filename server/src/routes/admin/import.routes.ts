import { Router } from 'express';
import * as importController from '../../controllers/import.controller.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { requireAdmin } from '../../middleware/role.middleware.js';

const router = Router();

router.use(authenticate, requireAdmin);

router.get('/template', importController.template);
router.post('/students/preview', importController.uploadSheet, importController.preview);
router.post('/students/validate', importController.validate);
router.post('/students/commit', importController.commit);

export default router;
