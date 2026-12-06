import crypto from 'node:crypto';
import { DbPool, withTransaction } from '../db/pool.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { OrganizationPublic } from '../types/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { signAccessToken } from '../utils/jwt.js';
import { slugify } from '../utils/password.js';

export class OrganizationService {
  constructor(
    private readonly db: DbPool,
    private readonly orgRepo = new OrganizationRepository(),
  ) {}

  private async resolveUniqueSlug(baseSlug: string): Promise<string> {
    if (!(await this.orgRepo.findSlugExists(this.db, baseSlug))) {
      return baseSlug;
    }
    for (let i = 0; i < 5; i++) {
      const candidate = `${baseSlug.slice(0, 56)}-${crypto.randomBytes(2).toString('hex')}`;
      if (!(await this.orgRepo.findSlugExists(this.db, candidate))) {
        return candidate;
      }
    }
    return `${baseSlug.slice(0, 48)}-${Date.now().toString(36)}`;
  }

  async listMyOrganizations(userId: string): Promise<OrganizationPublic[]> {
    return this.orgRepo.listForUser(this.db, userId);
  }

  async createOrganization(
    userId: string,
    email: string,
    input: {
      name: string;
      slug?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
      jobTitle?: string | null;
    },
  ): Promise<{
    organization: OrganizationPublic;
    organizations: OrganizationPublic[];
    activeOrganizationId: string;
    accessToken: string;
  }> {
    let resolvedSlug: string;
    if (input.slug) {
      const exists = await this.orgRepo.findSlugExists(this.db, input.slug);
      if (exists) {
        throw new ConflictError('An organization with this slug already exists');
      }
      resolvedSlug = input.slug;
    } else {
      resolvedSlug = await this.resolveUniqueSlug(slugify(input.name));
    }

    const organization = await withTransaction(this.db, (tx) =>
      this.orgRepo.createWithOwner(tx, {
        name: input.name,
        slug: resolvedSlug,
        industry: input.industry ?? null,
        size: input.size ?? null,
        timezone: input.timezone ?? 'UTC',
        ownerUserId: userId,
        jobTitle: input.jobTitle ?? null,
      }),
    );

    const organizations = await this.orgRepo.listForUser(this.db, userId);
    const accessToken = signAccessToken({
      userId,
      email,
      activeOrganizationId: organization.id,
    });

    return {
      organization,
      organizations,
      activeOrganizationId: organization.id,
      accessToken,
    };
  }

  async getOrganization(organizationId: string, userId: string): Promise<OrganizationPublic> {
    const org = await this.orgRepo.findForUser(this.db, organizationId, userId);
    if (!org) {
      throw new NotFoundError('Organization not found');
    }
    return org;
  }

  async updateOrganization(
    organizationId: string,
    userId: string,
    input: {
      name?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
    },
  ): Promise<OrganizationPublic> {
    const existing = await this.orgRepo.findForUser(this.db, organizationId, userId);
    if (!existing) {
      throw new NotFoundError('Organization not found');
    }
    if (existing.role !== 'owner' && existing.role !== 'admin') {
      throw new ForbiddenError('Only organization owners or admins can update settings');
    }

    const updated = await this.orgRepo.updateOrganization(this.db, organizationId, userId, input);
    if (!updated) {
      throw new NotFoundError('Organization not found');
    }
    return updated;
  }

  async switchOrganization(
    organizationId: string,
    userId: string,
    email: string,
  ): Promise<{
    organization: OrganizationPublic;
    activeOrganizationId: string;
    accessToken: string;
  }> {
    const org = await this.orgRepo.findForUser(this.db, organizationId, userId);
    if (!org) {
      throw new ForbiddenError('You do not belong to this organization');
    }
    if (org.status !== 'active' || org.membershipStatus !== 'active') {
      throw new ForbiddenError('Organization or membership is not active');
    }

    const accessToken = signAccessToken({
      userId,
      email,
      activeOrganizationId: org.id,
    });

    return {
      organization: org,
      activeOrganizationId: org.id,
      accessToken,
    };
  }
}
