import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { DbPool, withTransaction } from '../db/pool.js';
import { OrganizationRepository } from '../repositories/organization.repository.js';
import { RefreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { mapUserPublic, UserRepository } from '../repositories/user.repository.js';
import { OrganizationPublic, UserPublic } from '../types/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from '../utils/jwt.js';
import { hashPassword, slugify, verifyPassword } from '../utils/password.js';

export interface AuthSessionResult {
  user: UserPublic;
  organizations: OrganizationPublic[];
  activeOrganizationId: string | null;
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  constructor(
    private readonly db: DbPool,
    private readonly userRepo = new UserRepository(),
    private readonly orgRepo = new OrganizationRepository(),
    private readonly refreshRepo = new RefreshTokenRepository(),
  ) {}

  private getRefreshExpiryDate(): Date {
    const expires = new Date();
    expires.setDate(expires.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
    return expires;
  }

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

  async signup(
    input: {
      fullName: string;
      email: string;
      password: string;
      organization?: {
        name: string;
        slug?: string;
        industry?: string;
        size?: string;
        timezone?: string;
      };
    },
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResult> {
    const existing = await this.userRepo.findByEmail(this.db, input.email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    let orgSlug: string | null = null;
    if (input.organization) {
      if (input.organization.slug) {
        const taken = await this.orgRepo.findSlugExists(this.db, input.organization.slug);
        if (taken) {
          throw new ConflictError('An organization with this slug already exists');
        }
        orgSlug = input.organization.slug;
      } else {
        orgSlug = await this.resolveUniqueSlug(slugify(input.organization.name));
      }
    }

    const passwordHash = await hashPassword(input.password);
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);

    const { userRow, organizations } = await withTransaction(this.db, async (tx) => {
      const createdUser = await this.userRepo.createUser(tx, {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
      });

      const orgs: OrganizationPublic[] = [];
      if (input.organization && orgSlug) {
        const createdOrg = await this.orgRepo.createWithOwner(tx, {
          name: input.organization.name,
          slug: orgSlug,
          industry: input.organization.industry ?? null,
          size: input.organization.size ?? null,
          timezone: input.organization.timezone ?? 'UTC',
          ownerUserId: createdUser.id,
        });
        orgs.push(createdOrg);
      }

      await this.refreshRepo.create(tx, {
        userId: createdUser.id,
        tokenHash: refreshTokenHash,
        expiresAt: this.getRefreshExpiryDate(),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
      });

      return { userRow: createdUser, organizations: orgs };
    });

    const activeOrganizationId = organizations[0]?.id ?? null;
    const accessToken = signAccessToken({
      userId: userRow.id,
      email: userRow.email,
      activeOrganizationId,
    });

    return {
      user: mapUserPublic(userRow),
      organizations,
      activeOrganizationId,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  async login(
    input: { email: string; password: string; organizationId?: string },
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResult> {
    const userRow = await this.userRepo.findByEmail(this.db, input.email);
    if (!userRow) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await verifyPassword(input.password, userRow.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!userRow.is_active) {
      throw new ForbiddenError('Your account has been disabled');
    }

    const organizations = await this.orgRepo.listForUser(this.db, userRow.id);

    let activeOrganizationId: string | null = organizations[0]?.id ?? null;
    if (input.organizationId) {
      const match = organizations.find((o) => o.id === input.organizationId);
      if (!match) {
        throw new ForbiddenError('You do not have active access to the requested organization');
      }
      activeOrganizationId = match.id;
    }

    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);

    await withTransaction(this.db, async (tx) => {
      await this.userRepo.updateLastLogin(tx, userRow.id);
      await this.refreshRepo.create(tx, {
        userId: userRow.id,
        tokenHash: refreshTokenHash,
        expiresAt: this.getRefreshExpiryDate(),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
      });
    });

    const refreshedUser = (await this.userRepo.findById(this.db, userRow.id)) ?? userRow;
    const accessToken = signAccessToken({
      userId: refreshedUser.id,
      email: refreshedUser.email,
      activeOrganizationId,
    });

    return {
      user: mapUserPublic(refreshedUser),
      organizations,
      activeOrganizationId,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    preferredOrgId?: string | null,
    meta?: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError('Refresh token is required');
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const tokenRow = await this.refreshRepo.findByHash(this.db, tokenHash);
    if (!tokenRow) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    if (tokenRow.revoked_at !== null) {
      // Token reuse detected: revoke entire active session family for this user
      await this.refreshRepo.revokeAllForUser(this.db, tokenRow.user_id);
      throw new UnauthorizedError('Refresh token was already used or revoked');
    }

    if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
      throw new UnauthorizedError('Refresh token has expired');
    }

    const userRow = await this.userRepo.findById(this.db, tokenRow.user_id);
    if (!userRow || !userRow.is_active) {
      throw new UnauthorizedError('Account is inactive or no longer exists');
    }

    const organizations = await this.orgRepo.listForUser(this.db, userRow.id);
    const activeOrganizationId =
      preferredOrgId && organizations.some((o) => o.id === preferredOrgId)
        ? preferredOrgId
        : (organizations[0]?.id ?? null);

    const nextRawToken = generateRefreshToken();
    const nextTokenHash = hashRefreshToken(nextRawToken);

    await withTransaction(this.db, async (tx) => {
      await this.refreshRepo.revoke(tx, tokenHash, nextTokenHash);
      await this.refreshRepo.create(tx, {
        userId: userRow.id,
        tokenHash: nextTokenHash,
        expiresAt: this.getRefreshExpiryDate(),
        userAgent: meta?.userAgent,
        ipAddress: meta?.ipAddress,
      });
    });

    const accessToken = signAccessToken({
      userId: userRow.id,
      email: userRow.email,
      activeOrganizationId,
    });

    return {
      user: mapUserPublic(userRow),
      organizations,
      activeOrganizationId,
      accessToken,
      refreshToken: nextRawToken,
    };
  }

  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await this.refreshRepo.revoke(this.db, tokenHash);
  }

  async getMe(
    userId: string,
    activeOrganizationId: string | null,
  ): Promise<{
    user: UserPublic;
    organizations: OrganizationPublic[];
    activeOrganizationId: string | null;
  }> {
    const userRow = await this.userRepo.findById(this.db, userId);
    if (!userRow) {
      throw new NotFoundError('User not found');
    }
    const organizations = await this.orgRepo.listForUser(this.db, userId);
    const resolvedOrgId =
      activeOrganizationId && organizations.some((o) => o.id === activeOrganizationId)
        ? activeOrganizationId
        : (organizations[0]?.id ?? null);

    return {
      user: mapUserPublic(userRow),
      organizations,
      activeOrganizationId: resolvedOrgId,
    };
  }

  async updateMe(
    userId: string,
    input: { fullName?: string; email?: string },
  ): Promise<UserPublic> {
    if (input.email) {
      const existing = await this.userRepo.findByEmail(this.db, input.email);
      if (existing && existing.id !== userId) {
        throw new ConflictError('Email address is already in use');
      }
    }

    const updated = await this.userRepo.updateProfile(this.db, userId, input);
    if (!updated) {
      throw new NotFoundError('User not found');
    }
    return mapUserPublic(updated);
  }

  async changePassword(
    userId: string,
    input: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    const userRow = await this.userRepo.findById(this.db, userId);
    if (!userRow) {
      throw new NotFoundError('User not found');
    }

    const valid = await verifyPassword(input.currentPassword, userRow.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    const newHash = await hashPassword(input.newPassword);
    await withTransaction(this.db, async (tx) => {
      await this.userRepo.updatePassword(tx, userId, newHash);
      await this.refreshRepo.revokeAllForUser(tx, userId);
    });
  }
}
