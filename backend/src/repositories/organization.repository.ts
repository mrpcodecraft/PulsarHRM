import crypto from 'node:crypto';
import { DbQueryable } from '../db/pool.js';
import { MemberStatus, OrganizationPublic, OrgRole, OrgStatus } from '../types/index.js';

interface OrgJoinRow {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  size: string | null;
  timezone: string;
  status: OrgStatus;
  role: OrgRole;
  membership_status: MemberStatus;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface MembershipRow {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  status: MemberStatus;
}

function mapOrganizationPublic(row: OrgJoinRow): OrganizationPublic {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    industry: row.industry,
    size: row.size,
    timezone: row.timezone,
    status: row.status,
    role: row.role,
    membershipStatus: row.membership_status,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export class OrganizationRepository {
  async findSlugExists(db: DbQueryable, slug: string): Promise<boolean> {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM organizations WHERE slug = $1 LIMIT 1`,
      [slug],
    );
    return rows.length > 0;
  }

  async createWithOwner(
    db: DbQueryable,
    input: {
      name: string;
      slug: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
      ownerUserId: string;
      jobTitle?: string | null;
    },
  ): Promise<OrganizationPublic> {
    const orgId = crypto.randomUUID();
    const memberId = crypto.randomUUID();

    await db.query(
      `INSERT INTO organizations (id, name, slug, industry, size, timezone)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        orgId,
        input.name.trim(),
        input.slug.trim().toLowerCase(),
        input.industry?.trim() || null,
        input.size?.trim() || null,
        input.timezone?.trim() || 'UTC',
      ],
    );

    await db.query(
      `INSERT INTO organization_members (id, organization_id, user_id, role, job_title, status)
       VALUES ($1, $2, $3, 'owner', $4, 'active')`,
      [memberId, orgId, input.ownerUserId, input.jobTitle?.trim() || 'Founder / Owner'],
    );

    const created = await this.findForUser(db, orgId, input.ownerUserId);
    if (!created) {
      throw new Error('Failed to retrieve newly created organization');
    }
    return created;
  }

  async listForUser(db: DbQueryable, userId: string): Promise<OrganizationPublic[]> {
    const { rows } = await db.query<OrgJoinRow>(
      `SELECT o.id, o.name, o.slug, o.industry, o.size, o.timezone, o.status,
              m.role, m.status AS membership_status, o.created_at, o.updated_at
       FROM organizations o
       INNER JOIN organization_members m ON m.organization_id = o.id
       WHERE m.user_id = $1 AND m.status = 'active' AND o.status = 'active'
       ORDER BY o.created_at ASC`,
      [userId],
    );
    return rows.map(mapOrganizationPublic);
  }

  async findForUser(
    db: DbQueryable,
    organizationId: string,
    userId: string,
  ): Promise<OrganizationPublic | null> {
    const { rows } = await db.query<OrgJoinRow>(
      `SELECT o.id, o.name, o.slug, o.industry, o.size, o.timezone, o.status,
              m.role, m.status AS membership_status, o.created_at, o.updated_at
       FROM organizations o
       INNER JOIN organization_members m ON m.organization_id = o.id
       WHERE o.id = $1 AND m.user_id = $2
       LIMIT 1`,
      [organizationId, userId],
    );
    return rows[0] ? mapOrganizationPublic(rows[0]) : null;
  }

  async findMembership(
    db: DbQueryable,
    organizationId: string,
    userId: string,
  ): Promise<MembershipRow | null> {
    const { rows } = await db.query<MembershipRow>(
      `SELECT id, organization_id, user_id, role, status
       FROM organization_members
       WHERE organization_id = $1 AND user_id = $2
       LIMIT 1`,
      [organizationId, userId],
    );
    return rows[0] ?? null;
  }

  async updateOrganization(
    db: DbQueryable,
    organizationId: string,
    userId: string,
    input: {
      name?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
    },
  ): Promise<OrganizationPublic | null> {
    const fields: string[] = [];
    const params: unknown[] = [];

    if (input.name !== undefined) {
      params.push(input.name.trim());
      fields.push(`name = $${params.length}`);
    }
    if (input.industry !== undefined) {
      params.push(input.industry ? input.industry.trim() : null);
      fields.push(`industry = $${params.length}`);
    }
    if (input.size !== undefined) {
      params.push(input.size ? input.size.trim() : null);
      fields.push(`size = $${params.length}`);
    }
    if (input.timezone !== undefined) {
      params.push(input.timezone.trim());
      fields.push(`timezone = $${params.length}`);
    }

    if (fields.length > 0) {
      params.push(organizationId);
      await db.query(
        `UPDATE organizations
         SET ${fields.join(', ')}, updated_at = NOW()
         WHERE id = $${params.length}`,
        params,
      );
    }

    return this.findForUser(db, organizationId, userId);
  }

  async countActiveOwners(db: DbQueryable, organizationId: string): Promise<number> {
    const { rows } = await db.query<{ total: string | number }>(
      `SELECT COUNT(*) AS total
       FROM organization_members
       WHERE organization_id = $1 AND role = 'owner' AND status = 'active'`,
      [organizationId],
    );
    return Number(rows[0]?.total ?? 0);
  }
}
