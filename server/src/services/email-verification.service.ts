import crypto from 'crypto';
import { and, desc, eq, ne } from 'drizzle-orm';
import { db } from '../config/db.js';
import { emailOtps, users } from '../models/schema.js';
import { env } from '../config/env.js';
import { hashToken } from '../utils/jwt.js';
import { AppError } from '../utils/response.js';
import { sendVerificationCodeEmail } from '../utils/mailer.js';
import { audit } from './audit.service.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_GAP_MS = 45 * 1000;
const MAX_ATTEMPTS = 5;

/** Sends a 6-digit code to the address the user typed. The address is only saved once they enter the code. */
export async function requestEmailOtp(userId: string, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.contactEmail, email), ne(users.id, userId)))
    .limit(1);
  if (taken) throw new AppError('That email is already used by another account', 409);

  const [last] = await db.select().from(emailOtps).where(eq(emailOtps.userId, userId)).orderBy(desc(emailOtps.createdAt)).limit(1);
  if (last && Date.now() - last.createdAt.getTime() < RESEND_GAP_MS) {
    throw new AppError('Please wait a moment before asking for another code', 429);
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  await db.delete(emailOtps).where(eq(emailOtps.userId, userId));
  await db.insert(emailOtps).values({ userId, email, codeHash: hashToken(`${userId}:${code}`), expiresAt: new Date(Date.now() + OTP_TTL_MS) });

  const sent = await sendVerificationCodeEmail(email, code);
  // Without a mail key (local dev only) the code is returned so the flow can still be tried end to end.
  const devCode = !env.isProduction && !env.resend.apiKey ? code : undefined;
  return { sent, devCode };
}

export async function verifyEmailOtp(userId: string, code: string) {
  const [otp] = await db.select().from(emailOtps).where(eq(emailOtps.userId, userId)).orderBy(desc(emailOtps.createdAt)).limit(1);
  if (!otp || otp.expiresAt < new Date()) throw new AppError('This code has expired. Ask for a new one.', 400);
  if (otp.attempts >= MAX_ATTEMPTS) {
    await db.delete(emailOtps).where(eq(emailOtps.id, otp.id));
    throw new AppError('Too many wrong attempts. Ask for a new code.', 429);
  }
  if (otp.codeHash !== hashToken(`${userId}:${code.trim()}`)) {
    await db.update(emailOtps).set({ attempts: otp.attempts + 1 }).where(eq(emailOtps.id, otp.id));
    throw new AppError('That code is not right', 400);
  }

  try {
    await db.update(users).set({ contactEmail: otp.email, emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
  } catch {
    throw new AppError('That email is already used by another account', 409);
  }
  await db.delete(emailOtps).where(eq(emailOtps.userId, userId));
  await audit({ actorId: userId, action: 'Verified email', detail: otp.email });
  return { email: otp.email };
}
