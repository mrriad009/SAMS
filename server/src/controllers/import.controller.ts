import type { Request, Response } from 'express';
import multer from 'multer';
import * as importService from '../services/import.service.js';
import { sendSuccess, AppError } from '../utils/response.js';

export const uploadSheet = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
}).single('file');

export async function template(_req: Request, res: Response) {
  const buffer = await importService.buildTemplate();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="student-import-template.xlsx"');
  res.send(buffer);
}

// blank-cell fillers sent alongside the file or the edited rows
function readDefaults(body: Record<string, unknown> | undefined): importService.Defaults {
  const raw = (typeof body?.defaults === 'string' ? safeJson(body.defaults) : body?.defaults) ?? body ?? {};
  const pick = (k: string) => (typeof (raw as Record<string, unknown>)[k] === 'string' ? ((raw as Record<string, string>)[k]).trim() : '');
  return { program: pick('program'), level: pick('level'), section: pick('section'), batchYear: pick('batchYear') };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

const isImage = (file: Express.Multer.File) => file.mimetype.startsWith('image/') || /\.(png|jpe?g|bmp)$/i.test(file.originalname);

export async function preview(req: Request, res: Response) {
  if (!req.file) throw new AppError('Choose a file to upload', 400);
  const defaults = readDefaults(req.body);
  const result = isImage(req.file)
    ? await importService.previewImage(req.file.buffer, defaults)
    : await importService.previewStudents(req.file.buffer, req.file.originalname, defaults);
  return sendSuccess(res, result);
}

export async function validate(req: Request, res: Response) {
  const result = await importService.validateEdited(req.body?.rows, readDefaults(req.body));
  return sendSuccess(res, result);
}

export async function commit(req: Request, res: Response) {
  const result = await importService.commitStudents(req.body?.rows);
  return sendSuccess(res, result, `Imported ${result.created} students`);
}
