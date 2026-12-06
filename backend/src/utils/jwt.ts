import crypto from 'node:crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AuthContext } from '../types/index.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  orgId: string | null;
}

export function signAccessToken(auth: AuthContext): string {
  const payload: AccessTokenPayload = {
    sub: auth.userId,
    email: auth.email,
    orgId: auth.activeOrganizationId,
  };

  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'pulsehr-api',
  });
}

export function verifyAccessToken(token: string): AuthContext {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'pulsehr-api',
  }) as AccessTokenPayload;

  return {
    userId: decoded.sub,
    email: decoded.email,
    activeOrganizationId: decoded.orgId ?? null,
  };
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
