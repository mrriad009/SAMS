import type { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from '../services/auth.service.js';
import * as emailService from '../services/email-verification.service.js';
import { audit } from '../services/audit.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { env, isAdminRegistrationAllowed } from '../config/env.js';
import {
  crAccountEmail,
  DEMO_CR_SEMESTER,
  DEMO_CR_SECTION,
  parseCrLoginShortcut,
} from '../data/nubtk/cr-accounts.js';

const loginSchema = z.object({
  email: z.string().min(1, 'Email or username required'),
  password: z.string().min(1, 'Password required'),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  teacherId: z.string().min(1),
  designation: z.string().min(1),
  department: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

const forgotPasswordSchema = z.object({
  email: z.string().min(1, 'Enter your email or student ID'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

function setRefreshCookie(res: Response, token: string) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie('refreshToken', { path: '/api/auth' });
}

// Native apps have no cookie jar: they opt in with `X-Client: mobile` to get/send the refresh token in the body.
function isMobileClient(req: Request): boolean {
  return req.header('x-client') === 'mobile';
}

function normalizeLoginEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (value === 'admin') return 'admin@admin.com';
  if (value === 'student') return '11220321018@gmail.com';
  if (value === 'teacher' || value === 'cr') {
    return crAccountEmail(DEMO_CR_SEMESTER, DEMO_CR_SECTION);
  }
  const crShortcut = parseCrLoginShortcut(value);
  if (crShortcut) return crShortcut;
  // an email always contains '@', so anything else is a student ID (numeric or alphanumeric)
  if (!value.includes('@')) return `${value}@gmail.com`;
  return value;
}

export async function login(req: Request, res: Response) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);

  const email = normalizeLoginEmail(parsed.data.email);
  let result;
  try {
    result = await authService.login(email, parsed.data.password);
  } catch (error) {
    void audit({ action: 'Failed sign-in', actorName: email, method: 'POST', path: '/auth/login', status: 401, ip: req.ip });
    throw error;
  }
  void audit({ actorId: result.user.id, actorName: result.user.name, actorRole: result.user.role, action: 'Signed in', method: 'POST', path: '/auth/login', status: 200, ip: req.ip });
  setRefreshCookie(res, result.refreshToken);
  return sendSuccess(res, {
    accessToken: result.accessToken,
    user: result.user,
    ...(isMobileClient(req) && { refreshToken: result.refreshToken }),
  }, 'Login successful');
}

export async function register(req: Request, res: Response) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);

  const { db } = await import('../config/db.js');
  const { users } = await import('../models/schema.js');
  const { eq } = await import('drizzle-orm');
  const admins = await db.select().from(users).where(eq(users.role, 'admin'));

  if (admins.length > 0 && !isAdminRegistrationAllowed()) {
    return sendError(res, 'Registration disabled', 403);
  }

  const user = await authService.registerAdmin(parsed.data);
  return sendSuccess(res, user, 'Admin registered', 201);
}

export async function logout(req: Request, res: Response) {
  const refreshToken = req.cookies?.refreshToken ?? req.body?.refreshToken;
  await authService.logout(refreshToken, req.user?.userId);
  clearRefreshCookie(res);
  return sendSuccess(res, null, 'Logged out');
}

export async function refreshToken(req: Request, res: Response) {
  const token = req.cookies?.refreshToken ?? req.body?.refreshToken;
  if (!token) return sendError(res, 'Refresh token required', 401);

  const result = await authService.refreshAccessToken(token);
  setRefreshCookie(res, result.refreshToken);
  return sendSuccess(res, {
    accessToken: result.accessToken,
    ...(isMobileClient(req) && { refreshToken: result.refreshToken }),
  });
}

export async function me(req: Request, res: Response) {
  const user = await authService.getMe(req.user!.userId);
  return sendSuccess(res, user);
}

export async function changePassword(req: Request, res: Response) {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);

  const result = await authService.changePassword(
    req.user!.userId,
    parsed.data.currentPassword,
    parsed.data.newPassword
  );
  void audit({ actorId: req.user!.userId, actorRole: req.user!.role, action: 'Changed password', method: 'PATCH', path: '/auth/change-password', status: 200, ip: req.ip });
  return sendSuccess(res, result, 'Password changed');
}

export async function forgotPassword(req: Request, res: Response) {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);

  await authService.forgotPassword(normalizeLoginEmail(parsed.data.email));
  return sendSuccess(res, null, 'If the account has a verified email, a reset link has been sent');
}

export async function resetPassword(req: Request, res: Response) {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);

  await authService.resetPassword(parsed.data.token, parsed.data.newPassword);
  return sendSuccess(res, null, 'Password reset successful');
}

const emailSchema = z.object({ email: z.string().trim().email('Enter a valid email address') });
const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') });

export async function requestEmailCode(req: Request, res: Response) {
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);
  const result = await emailService.requestEmailOtp(req.user!.userId, parsed.data.email);
  return sendSuccess(res, result, 'Verification code sent');
}

export async function verifyEmailCode(req: Request, res: Response) {
  const parsed = codeSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, parsed.error.errors[0].message);
  return sendSuccess(res, await emailService.verifyEmailOtp(req.user!.userId, parsed.data.code), 'Email verified');
}
