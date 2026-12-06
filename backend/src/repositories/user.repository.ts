import crypto from 'node:crypto';
import { DbQueryable } from '../db/pool.js';
import { UserPublic } from '../types/index.js';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  is_active: boolean | number;
  last_login_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

export function mapUserPublic(row: UserRow): UserPublic {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export class UserRepository {
  async findByEmail(db: DbQueryable, email: string): Promise<UserRow | null> {
    const { rows } = await db.query<UserRow>(
      `SELECT id, email, password_hash, full_name, is_active, last_login_at, created_at, updated_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email.trim().toLowerCase()],
    );
    return rows[0] ?? null;
  }

  async findById(db: DbQueryable, id: string): Promise<UserRow | null> {
    const { rows } = await db.query<UserRow>(
      `SELECT id, email, password_hash, full_name, is_active, last_login_at, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async createUser(
    db: DbQueryable,
    input: { email: string; passwordHash: string; fullName: string },
  ): Promise<UserRow> {
    const id = crypto.randomUUID();
    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name)
       VALUES ($1, $2, $3, $4)`,
      [id, input.email.trim().toLowerCase(), input.passwordHash, input.fullName.trim()],
    );
    const created = await this.findById(db, id);
    if (!created) {
      throw new Error('Failed to retrieve newly created user');
    }
    return created;
  }

  async updateLastLogin(db: DbQueryable, userId: string): Promise<void> {
    await db.query(
      `UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [userId],
    );
  }

  async updateProfile(
    db: DbQueryable,
    userId: string,
    input: { fullName?: string; email?: string },
  ): Promise<UserRow | null> {
    const fields: string[] = [];
    const params: unknown[] = [];

    if (input.fullName !== undefined) {
      params.push(input.fullName.trim());
      fields.push(`full_name = $${params.length}`);
    }
    if (input.email !== undefined) {
      params.push(input.email.trim().toLowerCase());
      fields.push(`email = $${params.length}`);
    }

    if (fields.length > 0) {
      params.push(userId);
      await db.query(
        `UPDATE users
         SET ${fields.join(', ')}, updated_at = NOW()
         WHERE id = $${params.length}`,
        params,
      );
    }

    return this.findById(db, userId);
  }

  async updatePassword(db: DbQueryable, userId: string, passwordHash: string): Promise<void> {
    await db.query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [passwordHash, userId],
    );
  }
}
