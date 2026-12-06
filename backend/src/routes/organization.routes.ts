import { Router } from 'express';
import { DbPool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { OrganizationService } from '../services/organization.service.js';
import {
  createOrganizationSchema,
  orgIdParamSchema,
  updateOrganizationSchema,
} from '../validators/schemas.js';

export function createOrganizationRouter(db: DbPool): Router {
  const router = Router();
  const orgService = new OrganizationService(db);

  router.use(authenticate);

  router.get('/', async (req, res, next) => {
    try {
      const organizations = await orgService.listMyOrganizations(req.auth!.userId);
      res.json({ organizations });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', validate({ body: createOrganizationSchema }), async (req, res, next) => {
    try {
      const result = await orgService.createOrganization(
        req.auth!.userId,
        req.auth!.email,
        req.body,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:orgId', validate({ params: orgIdParamSchema }), async (req, res, next) => {
    try {
      const { orgId } = req.params as { orgId: string };
      const organization = await orgService.getOrganization(orgId, req.auth!.userId);
      res.json({ organization });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/:orgId',
    validate({ params: orgIdParamSchema, body: updateOrganizationSchema }),
    async (req, res, next) => {
      try {
        const { orgId } = req.params as { orgId: string };
        const organization = await orgService.updateOrganization(
          orgId,
          req.auth!.userId,
          req.body,
        );
        res.json({ organization });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/:orgId/switch', validate({ params: orgIdParamSchema }), async (req, res, next) => {
    try {
      const { orgId } = req.params as { orgId: string };
      const result = await orgService.switchOrganization(
        orgId,
        req.auth!.userId,
        req.auth!.email,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
