import { Router } from 'express';
import { DbPool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { createRequireTenant, requireRole } from '../middleware/requireTenant.js';
import { validate } from '../middleware/validate.js';
import { TenantUserService } from '../services/tenantUser.service.js';
import {
  createTenantUserSchema,
  listUsersQuerySchema,
  updateTenantUserSchema,
  userIdParamSchema,
} from '../validators/schemas.js';

export function createUserRouter(db: DbPool): Router {
  const router = Router();
  const userService = new TenantUserService(db);
  const requireTenant = createRequireTenant(db);

  router.use(authenticate, requireTenant);

  router.get('/', validate({ query: listUsersQuerySchema }), async (req, res, next) => {
    try {
      const query = req.query as unknown as {
        search?: string;
        role?: 'owner' | 'admin' | 'hr_manager' | 'manager' | 'employee';
        status?: 'active' | 'invited' | 'suspended';
        page: number;
        limit: number;
      };
      const result = await userService.listUsers(req.tenant!.organizationId, query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:userId', validate({ params: userIdParamSchema }), async (req, res, next) => {
    try {
      const { userId } = req.params as { userId: string };
      const user = await userService.getUser(req.tenant!.organizationId, userId);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireRole('owner', 'admin', 'hr_manager'),
    validate({ body: createTenantUserSchema }),
    async (req, res, next) => {
      try {
        const user = await userService.createUser(
          req.tenant!.organizationId,
          req.tenant!.role,
          req.body,
        );
        res.status(201).json({ user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:userId',
    requireRole('owner', 'admin', 'hr_manager'),
    validate({ params: userIdParamSchema, body: updateTenantUserSchema }),
    async (req, res, next) => {
      try {
        const { userId } = req.params as { userId: string };
        const user = await userService.updateUser(
          req.tenant!.organizationId,
          req.tenant!.role,
          userId,
          req.body,
        );
        res.json({ user });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:userId',
    requireRole('owner', 'admin', 'hr_manager'),
    validate({ params: userIdParamSchema }),
    async (req, res, next) => {
      try {
        const { userId } = req.params as { userId: string };
        await userService.deleteUser(
          req.tenant!.organizationId,
          req.auth!.userId,
          req.tenant!.role,
          userId,
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
