import type { Request, Response } from 'express';
import * as routineService from '../services/routine.service.js';
import { getStaffScope } from '../services/teacher.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { paramId } from '../utils/params.js';

export async function listRoutine(req: Request, res: Response) {
  let department = req.query.department as string | undefined;
  let semester = req.query.semester ? parseInt(req.query.semester as string, 10) : undefined;
  let section = req.query.section as string | undefined;

  if (req.user?.role === 'teacher') {
    const scope = await getStaffScope(req.user.userId);
    department = scope.department;
    semester = scope.semester ?? undefined;
    section = scope.section ?? undefined;
  }

  const slots = await routineService.listRoutine({ department, semester, section });
  return sendSuccess(res, slots);
}

export async function createSlot(req: Request, res: Response) {
  await routineService.assertCanEditSlot(req.user!, req.body);
  const slot = await routineService.createRoutineSlot(req.body);
  return sendSuccess(res, slot, 'Routine slot created', 201);
}

export async function updateSlot(req: Request, res: Response) {
  const id = paramId(req.params.id);
  const existing = await routineService.getRoutineSlot(id);
  // the slot must be in scope now, and still be in scope after the change
  await routineService.assertCanEditSlot(req.user!, existing);
  await routineService.assertCanEditSlot(req.user!, {
    courseId: req.body.courseId ?? existing.courseId,
    section: req.body.section ?? existing.section,
  });
  const slot = await routineService.updateRoutineSlot(id, req.body);
  return sendSuccess(res, slot, 'Routine slot updated');
}

export async function deleteSlot(req: Request, res: Response) {
  const id = paramId(req.params.id);
  await routineService.assertCanEditSlot(req.user!, await routineService.getRoutineSlot(id));
  await routineService.deleteRoutineSlot(id);
  return sendSuccess(res, null, 'Routine slot deleted');
}

export async function importRoutineSlots(req: Request, res: Response) {
  const slots = req.body.slots;
  if (!Array.isArray(slots) || slots.length === 0) {
    return sendError(res, 'No routine slots to import', 400);
  }

  if (req.user!.role !== 'admin') {
    // a class representative's slots always belong to their own section, and must pass the same checks as one slot
    const { section } = await getStaffScope(req.user!.userId);
    for (const slot of slots) {
      slot.section = section;
      await routineService.assertCanEditSlot(req.user!, slot);
    }
  }

  const result = await routineService.bulkImportRoutineSlots(slots);
  return sendSuccess(res, result, `Imported ${result.created} routine slots`);
}

export async function getStudentRoutine(req: Request, res: Response) {
  const slots = await routineService.getStudentRoutine(req.user!.userId);
  return sendSuccess(res, slots);
}
