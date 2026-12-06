export type OrgRole = 'owner' | 'admin' | 'hr_manager' | 'manager' | 'employee';
export type MemberStatus = 'active' | 'invited' | 'suspended';
export type OrgStatus = 'active' | 'suspended';

export interface UserPublic {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationPublic {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  size: string | null;
  timezone: string;
  status: OrgStatus;
  role: OrgRole;
  membershipStatus: MemberStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TenantUserPublic {
  id: string;
  membershipId: string;
  organizationId: string;
  email: string;
  fullName: string;
  role: OrgRole;
  status: MemberStatus;
  jobTitle: string | null;
  department: string | null;
  employeeCode: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthContext {
  userId: string;
  email: string;
  activeOrganizationId: string | null;
}

export interface TenantContext {
  organizationId: string;
  membershipId: string;
  role: OrgRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      tenant?: TenantContext;
    }
  }
}
