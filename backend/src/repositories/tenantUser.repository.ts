import crypto from 'node:crypto';
import { DbQueryable } from '../db/pool.js';
import { MemberStatus, OrgRole, TenantUserPublic } from '../types/index.js';

interface TenantUserRow {
  id: string;
  membership_id: string;
  organization_id: string;
  email: string;
  full_name: string;
  role: OrgRole;
  status: MemberStatus;
  job_title: string | null;
  department: string | null;
  employee_code: string | null;
  is_active: boolean | number;
  last_login_at: Date | string | null;
  joined_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapTenantUser(row: TenantUserRow): TenantUserPublic {
  return {
    id: row.id,
    membershipId: row.membership_id,
    organizationId: row.organization_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    jobTitle: row.job_title,
    department: row.department,
    employeeCode: row.employee_code,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    joinedAt: new Date(row.joined_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export interface ListTenantUsersFilter {
  organizationId: string;
  search?: string;
  role?: OrgRole;
  status?: MemberStatus;
  page: number;
  limit: number;
}

export class TenantUserRepository {
  async list(
    db: DbQueryable,
    filter: ListTenantUsersFilter,
  ): Promise<{ items: TenantUserPublic[]; total: number }> {
    const conditions: string[] = ['m.organization_id = $1'];
    const params: unknown[] = [filter.organizationId];

    if (filter.search && filter.search.trim()) {
      params.push(`%${filter.search.trim().toLowerCase()}%`);
      const idx = params.length;
      conditions.push(
        `(LOWER(u.full_name) LIKE $${idx} OR LOWER(u.email) LIKE $${idx} OR LOWER(COALESCE(m.job_title, '')) LIKE $${idx} OR LOWER(COALESCE(m.department, '')) LIKE $${idx} OR LOWER(COALESCE(m.employee_code, '')) LIKE $${idx})`,
      );
    }

    if (filter.role) {
      params.push(filter.role);
      conditions.push(`m.role = $${params.length}`);
    }

    if (filter.status) {
      params.push(filter.status);
      conditions.push(`m.status = $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');

    const countResult = await db.query<{ total: string | number }>(
      `SELECT COUNT(*) AS total
       FROM organization_members m
       INNER JOIN users u ON u.id = m.user_id
       WHERE ${whereClause}`,
      params,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const offset = (filter.page - 1) * filter.limit;
    const dataParams = [...params, filter.limit, offset];
    const { rows } = await db.query<TenantUserRow>(
      `SELECT u.id, m.id AS membership_id, m.organization_id, u.email, u.full_name,
              m.role, m.status, m.job_title, m.department, m.employee_code,
              u.is_active, u.last_login_at, m.joined_at, m.created_at, m.updated_at
       FROM organization_members m
       INNER JOIN users u ON u.id = m.user_id
       WHERE ${whereClause}
       ORDER BY m.created_at DESC, u.full_name ASC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams,
    );

    return {
      items: rows.map(mapTenantUser),
      total,
    };
  }

  async findByUserId(
    db: DbQueryable,
    organizationId: string,
    userId: string,
  ): Promise<TenantUserPublic | null> {
    const { rows } = await db.query<TenantUserRow>(
      `SELECT u.id, m.id AS membership_id, m.organization_id, u.email, u.full_name,
              m.role, m.status, m.job_title, m.department, m.employee_code,
              u.is_active, u.last_login_at, m.joined_at, m.created_at, m.updated_at
       FROM organization_members m
       INNER JOIN users u ON u.id = m.user_id
       WHERE m.organization_id = $1 AND u.id = $2
       LIMIT 1`,
      [organizationId, userId],
    );
    return rows[0] ? mapTenantUser(rows[0]) : null;
  }

  async addMembership(
    db: DbQueryable,
    input: {
      organizationId: string;
      userId: string;
      role: OrgRole;
      status: MemberStatus;
      jobTitle?: string | null;
      department?: string | null;
      employeeCode?: string | null;
    },
  ): Promise<TenantUserPublic> {
    const id = crypto.randomUUID();
    await db.query(
      `INSERT INTO organization_members (
         id, organization_id, user_id, role, status, job_title, department, employee_code
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        input.organizationId,
        input.userId,
        input.role,
        input.status,
        input.jobTitle?.trim() || null,
        input.department?.trim() || null,
        input.employeeCode?.trim() || null,
      ],
    );

    const created = await this.findByUserId(db, input.organizationId, input.userId);
    if (!created) {
      throw new Error('Failed to retrieve newly created organization member');
    }
    return created;
  }

  async updateMembership(
    db: DbQueryable,
    organizationId: string,
    userId: string,
    input: {
      role?: OrgRole;
      status?: MemberStatus;
      jobTitle?: string | null;
      department?: string | null;
      employeeCode?: string | null;
    },
  ): Promise<TenantUserPublic | null> {
    const fields: string[] = [];
    const params: unknown[] = [];

    if (input.role !== undefined) {
      params.push(input.role);
      fields.push(`role = $${params.length}`);
    }
    if (input.status !== undefined) {
      params.push(input.status);
      fields.push(`status = $${params.length}`);
    }
    if (input.jobTitle !== undefined) {
      params.push(input.jobTitle ? input.jobTitle.trim() : null);
      fields.push(`job_title = $${params.length}`);
    }
    if (input.department !== undefined) {
      params.push(input.department ? input.department.trim() : null);
      fields.push(`department = $${params.length}`);
    }
    if (input.employeeCode !== undefined) {
      params.push(input.employeeCode ? input.employeeCode.trim() : null);
      fields.push(`employee_code = $${params.length}`);
    }

    if (fields.length > 0) {
      params.push(organizationId, userId);
      await db.query(
        `UPDATE organization_members
         SET ${fields.join(', ')}, updated_at = NOW()
         WHERE organization_id = $${params.length - 1} AND user_id = $${params.length}`,
        params,
      );
    }

    return this.findByUserId(db, organizationId, userId);
  }

  async removeMembership(
    db: DbQueryable,
    organizationId: string,
    userId: string,
  ): Promise<boolean> {
    const result = await db.query(
      `DELETE FROM organization_members WHERE organization_id = $1 AND user_id = $2`,
      [organizationId, userId],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
