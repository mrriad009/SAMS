import { and, desc, eq, ilike, lt, or, sql } from 'drizzle-orm';
import type { Request, Response, NextFunction } from 'express';
import { db } from '../config/db.js';
import { auditLogs, users } from '../models/schema.js';

export interface AuditEntry {
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  method?: string;
  path?: string;
  status?: number;
  ip?: string;
  detail?: string;
}

/** Never lets a logging failure break the request that triggered it. */
export async function audit(entry: AuditEntry) {
  try {
    if (!entry.actorName && entry.actorId) {
      const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, entry.actorId)).limit(1);
      entry.actorName = row?.name;
    }
    await db.insert(auditLogs).values(entry);
  } catch (error) {
    console.error('[Audit] write failed:', error);
  }
}

// Readable names for the changes people care about; any other write still gets logged under its URL.
const LABELS: Array<[string, RegExp, string]> = [
  ['POST', /^\/admin\/sessions\/[^/]+\/attendance/, 'Saved attendance'],
  ['PATCH', /^\/admin\/attendance\//, 'Edited an attendance record'],
  ['POST', /^\/student\/attendance\/check-in/, 'Student QR check-in'],
  ['POST', /^\/admin\/sessions\/[^/]+\/qr/, 'Opened QR check-in'],
  ['POST', /^\/admin\/sessions$/, 'Created a class session'],
  ['POST', /^\/admin\/routine\/import/, 'Imported routine'],
  ['POST', /^\/admin\/routine$/, 'Added a routine slot'],
  ['PATCH', /^\/admin\/routine\//, 'Changed a routine slot'],
  ['DELETE', /^\/admin\/routine\//, 'Deleted a routine slot'],
  ['PATCH', /^\/admin\/leave\//, 'Reviewed a leave request'],
  ['POST', /^\/student\/leave/, 'Sent a leave request'],
  ['POST', /^\/admin\/students\/[^/]+\/reset-password/, 'Reset a student password'],
  ['POST', /^\/admin\/students$/, 'Created a student'],
  ['PATCH', /^\/admin\/students\//, 'Edited a student'],
  ['DELETE', /^\/admin\/students\//, 'Deleted a student'],
  ['POST', /^\/admin\/import\/students\/commit/, 'Imported students'],
  ['POST', /^\/admin\/announcements/, 'Posted an announcement'],
  ['PATCH', /^\/admin\/announcements\//, 'Edited an announcement'],
  ['DELETE', /^\/admin\/announcements\//, 'Deleted an announcement'],
  ['POST', /^\/admin\/courses\/[^/]+\/enroll/, 'Enrolled students in a course'],
  ['POST', /^\/admin\/courses/, 'Added a course'],
  ['PATCH', /^\/admin\/courses\//, 'Edited a course'],
  ['DELETE', /^\/admin\/courses\//, 'Deleted a course'],
  ['PATCH', /^\/admin\/reports\/(settings|profile)/, 'Changed settings'],
];

export function labelFor(method: string, path: string): string {
  return LABELS.find(([m, re]) => m === method && re.test(path))?.[2] ?? `${method} ${path}`;
}

/** Records every successful change made by a signed-in user. Mounted once, covers every route. */
export function auditTrail(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  res.on('finish', () => {
    const user = req.user;
    // auth routes log themselves with more detail (and login has no user yet)
    if (!user || res.statusCode >= 400 || /\/auth\//.test(req.originalUrl)) return;
    const path = req.originalUrl.split('?')[0].replace(/^\/api(\/v1)?/, '');
    void (async () => {
      const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, user.userId)).limit(1);
      await audit({
        actorId: user.userId,
        actorName: row?.name ?? user.email,
        actorRole: user.role,
        action: labelFor(req.method, path),
        method: req.method,
        path: path.slice(0, 255),
        status: res.statusCode,
        ip: req.ip,
      });
    })();
  });
  next();
}

export async function listAuditLogs(opts: { limit?: number; before?: string; q?: string; role?: string }) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const filters = [];
  if (opts.before) filters.push(lt(auditLogs.createdAt, new Date(opts.before)));
  if (opts.role) filters.push(eq(auditLogs.actorRole, opts.role));
  if (opts.q) {
    const like = `%${opts.q}%`;
    filters.push(or(ilike(auditLogs.action, like), ilike(auditLogs.actorName, like), ilike(auditLogs.detail, like), ilike(auditLogs.path, like)));
  }
  const rows = await db
    .select()
    .from(auditLogs)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit + 1);
  const hasMore = rows.length > limit;
  return { items: rows.slice(0, limit), nextBefore: hasMore ? rows[limit - 1].createdAt.toISOString() : null };
}

/** Keeps the table from growing forever. */
export async function pruneAuditLogs(days = 180) {
  await db.delete(auditLogs).where(sql`${auditLogs.createdAt} < now() - (${days} || ' days')::interval`);
}
