import { Request, Response, Router } from 'express';
import { env } from '../config/env.js';
import { DbPool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { AuthService } from '../services/auth.service.js';
import {
  changePasswordSchema,
  loginSchema,
  signupSchema,
  updateProfileSchema,
} from '../validators/schemas.js';

const REFRESH_COOKIE_NAME = 'hrm_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.COOKIE_SECURE,
    path: '/api/auth',
  });
}

function getRequestMeta(req: Request): { userAgent?: string; ipAddress?: string } {
  return {
    userAgent: req.header('user-agent'),
    ipAddress: req.ip,
  };
}

export function createAuthRouter(db: DbPool): Router {
  const router = Router();
  const authService = new AuthService(db);

  router.post('/signup', validate({ body: signupSchema }), async (req, res, next) => {
    try {
      const result = await authService.signup(req.body, getRequestMeta(req));
      setRefreshCookie(res, result.refreshToken);
      res.status(201).json({
        user: result.user,
        organizations: result.organizations,
        activeOrganizationId: result.activeOrganizationId,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', validate({ body: loginSchema }), async (req, res, next) => {
    try {
      const result = await authService.login(req.body, getRequestMeta(req));
      setRefreshCookie(res, result.refreshToken);
      res.json({
        user: result.user,
        organizations: result.organizations,
        activeOrganizationId: result.activeOrganizationId,
        accessToken: result.accessToken,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const rawToken =
        (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ??
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);
      const preferredOrgId = req.header('x-organization-id')?.trim() || null;

      const result = await authService.refresh(rawToken, preferredOrgId, getRequestMeta(req));
      setRefreshCookie(res, result.refreshToken);
      res.json({
        user: result.user,
        organizations: result.organizations,
        activeOrganizationId: result.activeOrganizationId,
        accessToken: result.accessToken,
      });
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await authService.logout(rawToken);
      clearRefreshCookie(res);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      const preferredOrgId =
        req.header('x-organization-id')?.trim() || req.auth!.activeOrganizationId;
      const result = await authService.getMe(req.auth!.userId, preferredOrgId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/me',
    authenticate,
    validate({ body: updateProfileSchema }),
    async (req, res, next) => {
      try {
        const user = await authService.updateMe(req.auth!.userId, req.body);
        res.json({ user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/change-password',
    authenticate,
    validate({ body: changePasswordSchema }),
    async (req, res, next) => {
      try {
        await authService.changePassword(req.auth!.userId, req.body);
        clearRefreshCookie(res);
        res.json({ message: 'Password updated successfully. Please sign in again.' });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
