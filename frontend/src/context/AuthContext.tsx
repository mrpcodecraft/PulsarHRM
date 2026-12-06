import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getActiveOrganizationId, setSessionTokens } from '../api/client';
import { AuthSessionResponse, OrganizationPublic, UserPublic } from '../types/api';

interface AuthContextValue {
  user: UserPublic | null;
  organizations: OrganizationPublic[];
  activeOrganization: OrganizationPublic | null;
  activeOrganizationId: string | null;
  isInitializing: boolean;
  login: (payload: { email: string; password: string; organizationId?: string }) => Promise<AuthSessionResponse>;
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
  }) => Promise<AuthSessionResponse>;
  logout: () => Promise<void>;
  createOrganization: (payload: {
    name: string;
    slug?: string;
    industry?: string | null;
    size?: string | null;
    timezone?: string;
    jobTitle?: string | null;
  }) => Promise<OrganizationPublic>;
  switchOrganization: (orgId: string) => Promise<void>;
  updateOrganization: (
    orgId: string,
    payload: {
      name?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
    },
  ) => Promise<OrganizationPublic>;
  updateProfile: (payload: { fullName?: string; email?: string }) => Promise<UserPublic>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationPublic[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(() => getActiveOrganizationId());
  const [isInitializing, setIsInitializing] = useState(true);

  const applySession = useCallback((session: AuthSessionResponse) => {
    setSessionTokens(session.accessToken, session.activeOrganizationId);
    setUser(session.user);
    setOrganizations(session.organizations);
    setActiveOrgId(session.activeOrganizationId);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const session = await api.auth.refresh();
      applySession(session);
    } catch {
      setSessionTokens(null);
      setUser(null);
      setOrganizations([]);
    }
  }, [applySession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await api.auth.refresh();
        if (active) {
          applySession(session);
        }
      } catch {
        if (active) {
          setSessionTokens(null);
          setUser(null);
          setOrganizations([]);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (payload: { email: string; password: string; organizationId?: string }) => {
      const session = await api.auth.login(payload);
      applySession(session);
      return session;
    },
    [applySession],
  );

  const signup = useCallback(
    async (payload: {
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
    }) => {
      const session = await api.auth.signup(payload);
      applySession(session);
      return session;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      setSessionTokens(null, null);
      setUser(null);
      setOrganizations([]);
      setActiveOrgId(null);
    }
  }, []);

  const createOrganization = useCallback(
    async (payload: {
      name: string;
      slug?: string;
      industry?: string | null;
      size?: string | null;
      timezone?: string;
      jobTitle?: string | null;
    }) => {
      const res = await api.organizations.create(payload);
      setSessionTokens(res.accessToken, res.activeOrganizationId);
      setOrganizations(res.organizations);
      setActiveOrgId(res.activeOrganizationId);
      return res.organization;
    },
    [],
  );

  const switchOrganization = useCallback(async (orgId: string) => {
    const res = await api.organizations.switch(orgId);
    setSessionTokens(res.accessToken, res.activeOrganizationId);
    setActiveOrgId(res.activeOrganizationId);
    setOrganizations((prev) =>
      prev.map((org) => (org.id === res.organization.id ? res.organization : org)),
    );
  }, []);

  const updateOrganization = useCallback(
    async (
      orgId: string,
      payload: {
        name?: string;
        industry?: string | null;
        size?: string | null;
        timezone?: string;
      },
    ) => {
      const res = await api.organizations.update(orgId, payload);
      setOrganizations((prev) =>
        prev.map((org) => (org.id === res.organization.id ? res.organization : org)),
      );
      return res.organization;
    },
    [],
  );

  const updateProfile = useCallback(async (payload: { fullName?: string; email?: string }) => {
    const res = await api.auth.updateMe(payload);
    setUser(res.user);
    return res.user;
  }, []);

  const activeOrganization = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) ?? organizations[0] ?? null,
    [organizations, activeOrgId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      organizations,
      activeOrganization,
      activeOrganizationId: activeOrganization?.id ?? null,
      isInitializing,
      login,
      signup,
      logout,
      createOrganization,
      switchOrganization,
      updateOrganization,
      updateProfile,
      refreshSession,
    }),
    [
      user,
      organizations,
      activeOrganization,
      isInitializing,
      login,
      signup,
      logout,
      createOrganization,
      switchOrganization,
      updateOrganization,
      updateProfile,
      refreshSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
