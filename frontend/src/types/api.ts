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

export interface AuthSessionResponse {
  user: UserPublic;
  organizations: OrganizationPublic[];
  activeOrganizationId: string | null;
  accessToken: string;
}

export interface PaginatedUsersResponse {
  items: TenantUserPublic[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, string[] | undefined>;
  };
}
