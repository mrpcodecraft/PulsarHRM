import { DbPool, withTransaction } from '../db/pool.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { TenantUserRepository } from '../repositories/tenantUser.repository.js';
import { UserRepository } from '../repositories/user.repository.js';
import { MemberStatus, OrgRole, TenantUserPublic } from '../types/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';

export class TenantUserService {
  constructor(
    private readonly db: DbPool,
    private readonly tenantUserRepo = new TenantUserRepository(),
    private readonly userRepo = new UserRepository(),
    private readonly orgRepo = new OrganizationRepository(),
  ) {}

  private assertCanAssignRole(actorRole: OrgRole, targetRole: OrgRole): void {
    if (targetRole === 'owner' && actorRole !== 'owner') {
      throw new ForbiddenError('Only an organization owner can assign the owner role');
    }
    if (targetRole === 'admin' && actorRole !== 'owner' && actorRole !== 'admin') {
      throw new ForbiddenError('Only an owner or admin can assign the admin role');
    }
  }

  private assertCanModifyTarget(actorRole: OrgRole, targetCurrentRole: OrgRole): void {
    if (targetCurrentRole === 'owner' && actorRole !== 'owner') {
      throw new ForbiddenError('Only an organization owner can modify or remove an owner');
    }
    if (targetCurrentRole === 'admin' && actorRole !== 'owner' && actorRole !== 'admin') {
      throw new ForbiddenError('Only an owner or admin can modify or remove an admin');
    }
  }

  async listUsers(
    organizationId: string,
    query: {
      search?: string;
      role?: OrgRole;
      status?: MemberStatus;
      page: number;
      limit: number;
    },
  ): Promise<{
    items: TenantUserPublic[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const { items, total } = await this.tenantUserRepo.list(this.db, {
      organizationId,
      ...query,
    });
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getUser(organizationId: string, userId: string): Promise<TenantUserPublic> {
    const user = await this.tenantUserRepo.findByUserId(this.db, organizationId, userId);
    if (!user) {
      throw new NotFoundError('User not found in this organization');
    }
    return user;
  }

  async createUser(
    organizationId: string,
    actorRole: OrgRole,
    input: {
      fullName: string;
      email: string;
      password?: string;
      role: OrgRole;
      status: MemberStatus;
      jobTitle?: string | null;
      department?: string | null;
      employeeCode?: string | null;
    },
  ): Promise<TenantUserPublic> {
    this.assertCanAssignRole(actorRole, input.role);

    const existingUser = await this.userRepo.findByEmail(this.db, input.email);
    if (existingUser) {
      const existingMembership = await this.orgRepo.findMembership(
        this.db,
        organizationId,
        existingUser.id,
      );
      if (existingMembership) {
        throw new ConflictError('This user is already a member of the organization');
      }
    } else if (!input.password) {
      throw new ValidationError('Password is required when creating a new user', {
        password: ['Password is required for a new user account'],
      });
    }

    const passwordHash = input.password ? await hashPassword(input.password) : null;

    return withTransaction(this.db, async (tx) => {
      let userId: string;
      if (existingUser) {
        userId = existingUser.id;
      } else {
        const created = await this.userRepo.createUser(tx, {
          email: input.email,
          passwordHash: passwordHash!,
          fullName: input.fullName,
        });
        userId = created.id;
      }

      return this.tenantUserRepo.addMembership(tx, {
        organizationId,
        userId,
        role: input.role,
        status: input.status,
        jobTitle: input.jobTitle ?? null,
        department: input.department ?? null,
        employeeCode: input.employeeCode ?? null,
      });
    });
  }

  async updateUser(
    organizationId: string,
    actorRole: OrgRole,
    targetUserId: string,
    input: {
      fullName?: string;
      email?: string;
      role?: OrgRole;
      status?: MemberStatus;
      jobTitle?: string | null;
      department?: string | null;
      employeeCode?: string | null;
    },
  ): Promise<TenantUserPublic> {
    const existing = await this.tenantUserRepo.findByUserId(this.db, organizationId, targetUserId);
    if (!existing) {
      throw new NotFoundError('User not found in this organization');
    }

    this.assertCanModifyTarget(actorRole, existing.role);
    if (input.role !== undefined) {
      this.assertCanAssignRole(actorRole, input.role);
    }

    const removingOwnerPrivilege =
      existing.role === 'owner' &&
      existing.status === 'active' &&
      ((input.role !== undefined && input.role !== 'owner') ||
        (input.status !== undefined && input.status !== 'active'));

    if (removingOwnerPrivilege) {
      const ownerCount = await this.orgRepo.countActiveOwners(this.db, organizationId);
      if (ownerCount <= 1) {
        throw new BadRequestError('Organization must retain at least one active owner');
      }
    }

    if (input.email && input.email.trim().toLowerCase() !== existing.email) {
      const emailOwner = await this.userRepo.findByEmail(this.db, input.email);
      if (emailOwner && emailOwner.id !== targetUserId) {
        throw new ConflictError('Email address is already in use by another account');
      }
    }

    return withTransaction(this.db, async (tx) => {
      if (input.fullName !== undefined || input.email !== undefined) {
        await this.userRepo.updateProfile(tx, targetUserId, {
          fullName: input.fullName,
          email: input.email,
        });
      }

      const updated = await this.tenantUserRepo.updateMembership(tx, organizationId, targetUserId, {
        role: input.role,
        status: input.status,
        jobTitle: input.jobTitle,
        department: input.department,
        employeeCode: input.employeeCode,
      });

      if (!updated) {
        throw new NotFoundError('User not found in this organization');
      }
      return updated;
    });
  }

  async deleteUser(
    organizationId: string,
    actorUserId: string,
    actorRole: OrgRole,
    targetUserId: string,
  ): Promise<void> {
    const existing = await this.tenantUserRepo.findByUserId(this.db, organizationId, targetUserId);
    if (!existing) {
      throw new NotFoundError('User not found in this organization');
    }

    this.assertCanModifyTarget(actorRole, existing.role);

    if (existing.role === 'owner' && existing.status === 'active') {
      const ownerCount = await this.orgRepo.countActiveOwners(this.db, organizationId);
      if (ownerCount <= 1) {
        throw new BadRequestError('Cannot remove the last active owner of the organization');
      }
    }

    if (actorUserId === targetUserId && existing.role === 'owner') {
      throw new BadRequestError('Owners cannot delete themselves directly from the directory');
    }

    const removed = await this.tenantUserRepo.removeMembership(
      this.db,
      organizationId,
      targetUserId,
    );
    if (!removed) {
      throw new NotFoundError('User not found in this organization');
    }
  }
}
