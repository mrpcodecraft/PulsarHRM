import {
  ApiErrorPayload,
  AuthSessionResponse,
  MemberStatus,
  OrganizationPublic,
  OrgRole,
  PaginatedUsersResponse,
  TenantUserPublic,
  UserPublic,
} from '../types/api';

const ACTIVE_ORG_STORAGE_KEY = 'pulsehr_active_org_id';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let accessToken: string | null = null;
let activeOrganizationId: string | null =
  typeof window !== 'undefined' ? window.localStorage.getItem(ACTIVE_ORG_STORAGE_KEY) : null;
let refreshPromise: Promise<string | null> | null = null;

export function setSessionTokens(token: string | null, orgId?: string | null): void {
  accessToken = token;
  if (orgId !== undefined) {
    activeOrganizationId = orgId;
    if (typeof window !== 'undefined') {
      if (orgId) {
        window.localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
      } else {
        window.localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      }
    }
  }
}

export function getActiveOrganizationId(): string | null {
  return activeOrganizationId;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  let payload: ApiErrorPayload = {};
  try {
    payload = (await res.json()) as ApiErrorPayload;
  } catch {
    // Non-JSON response
  }
  return new ApiClientError(
    res.status,
    payload.error?.code ?? 'REQUEST_FAILED',
    payload.error?.message ?? `Request failed with status ${res.status}`,
    payload.error?.details,
  );
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const headers: Record<string, string> = {};
      if (activeOrganizationId) {
        headers['X-Organization-Id'] = activeOrganizationId;
      }

      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        setSessionTokens(null);
        return null;
      }
      const data = (await res.json()) as AuthSessionResponse;
      setSessionTokens(data.accessToken, data.activeOrganizationId);
      return data.accessToken;
    } catch {
      setSessionTokens(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRetry?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuthRetry, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }
  if (activeOrganizationId && !headers['X-Organization-Id']) {
    headers['X-Organization-Id'] = activeOrganizationId;
  }

  const res = await fetch(`/api${path}`, {
    ...rest,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && !skipAuthRetry && !path.startsWith('/auth/login') && !path.startsWith('/auth/signup') && !path.startsWith('/auth/refresh')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<T>(path, { ...options, skipAuthRetry: true });
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const api = {
  auth: {
    signup: (payload: {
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
    }) => request<AuthSessionResponse>('/auth/signup', { method: 'POST', body: payload }),

    login: (payload: { email: string; password: string; organizationId?: string }) =>
      request<AuthSessionResponse>('/auth/login', { method: 'POST', body: payload }),

    refresh: () =>
      request<AuthSessionResponse>('/auth/refresh', { method: 'POST', skipAuthRetry: true }),

    logout: () => request<void>('/auth/logout', { method: 'POST', skipAuthRetry: true }),

    me: () =>
      request<{
        user: UserPublic;
        organizations: OrganizationPublic[];
        activeOrganizationId: string | null;
      }>('/auth/me'),

    updateMe: (payload: { fullName?: string; email?: string }) =>
      request<{ user: UserPublic }>('/auth/me', { method: 'PATCH', body: payload }),

    changePassword: (payload: { currentPassword: string; newPassword: string }) =>
      request<{ message: string }>('/auth/change-password', { method: 'POST', body: payload }),
  },

  organizations: {
    list: () => request<{ organizations: OrganizationPublic[] }>('/organizations'),

    create: (payload: {
      name: string;
      slug?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
      jobTitle?: string | null;
    }) =>
      request<{
        organization: OrganizationPublic;
        organizations: OrganizationPublic[];
        activeOrganizationId: string;
        accessToken: string;
      }>('/organizations', { method: 'POST', body: payload }),

    update: (
      orgId: string,
      payload: {
        name?: string;
        industry?: string | null;
        size?: string | null;
        timezone?: string;
      },
    ) => request<{ organization: OrganizationPublic }>(`/organizations/${orgId}`, { method: 'PATCH', body: payload }),

    switch: (orgId: string) =>
      request<{
        organization: OrganizationPublic;
        activeOrganizationId: string;
        accessToken: string;
      }>(`/organizations/${orgId}/switch`, { method: 'POST' }),
  },

  users: {
    list: (params: {
      search?: string;
      role?: OrgRole | '';
      status?: MemberStatus | '';
      page?: number;
      limit?: number;
    }) => {
      const qs = new URLSearchParams();
      if (params.search) qs.set('search', params.search);
      if (params.role) qs.set('role', params.role);
      if (params.status) qs.set('status', params.status);
      if (params.page) qs.set('page', String(params.page));
      if (params.limit) qs.set('limit', String(params.limit));
      const query = qs.toString();
      return request<PaginatedUsersResponse>(`/users${query ? `?${query}` : ''}`);
    },

    get: (userId: string) => request<{ user: TenantUserPublic }>(`/users/${userId}`),

    create: (payload: {
      fullName: string;
      email: string;
      password?: string;
      role: OrgRole;
      status: MemberStatus;
      jobTitle?: string | null;
      department?: string | null;
      employeeCode?: string | null;
    }) => request<{ user: TenantUserPublic }>('/users', { method: 'POST', body: payload }),

    update: (
      userId: string,
      payload: {
        fullName?: string;
        email?: string;
        role?: OrgRole;
        status?: MemberStatus;
        jobTitle?: string | null;
        department?: string | null;
        employeeCode?: string | null;
      },
    ) => request<{ user: TenantUserPublic }>(`/users/${userId}`, { method: 'PATCH', body: payload }),

    delete: (userId: string) => request<void>(`/users/${userId}`, { method: 'DELETE' }),
  },
};
