import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { DbPool } from '../db/pool.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { OrgRole } from '../types/index.js';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';

const uuidSchema = z.string().uuid();

export function createRequireTenant(db: DbPool, orgRepo = new OrganizationRepository()) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth) {
        throw new UnauthorizedError();
      }

      const headerOrgId = req.header('x-organization-id')?.trim();
      const orgId = headerOrgId || req.auth.activeOrganizationId;

      if (!orgId) {
        throw new BadRequestError('Active organization context is required (X-Organization-Id)');
      }

      if (!uuidSchema.safeParse(orgId).success) {
        throw new BadRequestError('Invalid organization ID format');
      }

      const orgMembership = await orgRepo.findForUser(db, orgId, req.auth.userId);
      if (!orgMembership) {
        throw new ForbiddenError('You do not belong to this organization');
      }

      if (orgMembership.status !== 'active') {
        throw new ForbiddenError('This organization is currently suspended');
      }

      if (orgMembership.membershipStatus !== 'active') {
        throw new ForbiddenError('Your membership in this organization is not active');
      }

      const membership = await orgRepo.findMembership(db, orgId, req.auth.userId);
      if (!membership) {
        throw new ForbiddenError('Membership not found');
      }

      req.tenant = {
        organizationId: orgId,
        membershipId: membership.id,
        role: membership.role,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: OrgRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.tenant) {
      next(new ForbiddenError('Tenant context missing'));
      return;
    }

    if (!allowedRoles.includes(req.tenant.role)) {
      next(new ForbiddenError('Insufficient permissions for this organization action'));
      return;
    }

    next();
  };
}
