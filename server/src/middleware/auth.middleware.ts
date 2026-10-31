import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, type TokenPayload } from '../utils/jwt.js';
import { sendError } from '../utils/response.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/** Account-setup endpoints a user may still call before replacing their first password */
const SETUP_PATHS = /\/auth\/(me|change-password|logout|refresh-token|email\/)/;

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    sendError(res, 'Authentication required', 401);
    return;
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = verifyAccessToken(token);
  } catch {
    sendError(res, 'Invalid or expired token', 401);
    return;
  }
  if (req.user.mustChange && !SETUP_PATHS.test(req.originalUrl.split('?')[0])) {
    sendError(res, 'Change your password to continue', 403, { code: 'PASSWORD_CHANGE_REQUIRED' });
    return;
  }
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    try {
      req.user = verifyAccessToken(authHeader.split(' ')[1]);
    } catch {
      // ignore
    }
  }
  next();
}
