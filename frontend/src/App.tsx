import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { AppShell } from './components/layout/AppShell';
import { useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { OnboardingOrgPage } from './pages/OnboardingOrgPage';
import { OrganizationSettingsPage } from './pages/OrganizationSettingsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SignupPage } from './pages/SignupPage';
import { UsersPage } from './pages/UsersPage';

const FullPageLoader: React.FC = () => (
  <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
    <CircularProgress aria-label="Loading PulseHR" />
  </Box>
);

const PublicOnlyRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, organizations, isInitializing } = useAuth();
  if (isInitializing) return <FullPageLoader />;
  if (user) {
    return (
      <Navigate
        to={organizations.length === 0 ? '/onboarding/organization' : '/users'}
        replace
      />
    );
  }
  return children;
};

const ProtectedRoute: React.FC<{ requireOrg?: boolean; children: React.ReactElement }> = ({
  requireOrg = true,
  children,
}) => {
  const { user, organizations, isInitializing } = useAuth();
  if (isInitializing) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (requireOrg && organizations.length === 0) {
    return <Navigate to="/onboarding/organization" replace />;
  }
  return children;
};

export const App: React.FC = () => {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicOnlyRoute>
            <SignupPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/onboarding/organization"
        element={
          <ProtectedRoute requireOrg={false}>
            <OnboardingOrgPage />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute requireOrg>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/users" element={<UsersPage />} />
        <Route path="/organization" element={<OrganizationSettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/users" replace />} />
    </Routes>
  );
};

export default App;
