import crypto from 'node:crypto';
import { DbQueryable } from '../db/pool.js';

export interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date | string;
  revoked_at: Date | string | null;
  replaced_by_token_hash: string | null;
}

export class RefreshTokenRepository {
  async create(
    db: DbQueryable,
    input: {
      userId: string;
      tokenHash: string;
      expiresAt: Date;
      userAgent?: string;
      ipAddress?: string;
    },
  ): Promise<void> {
    const id = crypto.randomUUID();
    await db.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, user_agent, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        input.userId,
        input.tokenHash,
        input.expiresAt,
        input.userAgent ?? null,
        input.ipAddress ?? null,
      ],
    );
  }

  async findByHash(db: DbQueryable, tokenHash: string): Promise<RefreshTokenRow | null> {
    const { rows } = await db.query<RefreshTokenRow>(
      `SELECT id, user_id, token_hash, expires_at, revoked_at, replaced_by_token_hash
       FROM refresh_tokens
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash],
    );
    return rows[0] ?? null;
  }

  async revoke(
    db: DbQueryable,
    tokenHash: string,
    replacedByTokenHash?: string,
  ): Promise<void> {
    await db.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), replaced_by_token_hash = COALESCE($2, replaced_by_token_hash)
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash, replacedByTokenHash ?? null],
    );
  }

  async revokeAllForUser(db: DbQueryable, userId: string): Promise<void> {
    await db.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
  }
}
