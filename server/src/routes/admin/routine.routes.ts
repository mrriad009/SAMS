import { Router } from 'express';
import * as routineController from '../../controllers/routine.controller.js';
import { authenticate } from '../../middleware/auth.middleware.js';
import { requireAdmin, requireRole } from '../../middleware/role.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'teacher'), routineController.listRoutine);
router.post('/import', requireRole('admin', 'teacher'), routineController.importRoutineSlots);
// the controller narrows teachers to class representatives editing their own section
router.post('/', requireRole('admin', 'teacher'), routineController.createSlot);
router.patch('/:id', requireRole('admin', 'teacher'), routineController.updateSlot);
router.delete('/:id', requireRole('admin', 'teacher'), routineController.deleteSlot);

export default router;
