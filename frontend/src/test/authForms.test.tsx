import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { theme } from '../theme/theme';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';
import { UsersPage } from '../pages/UsersPage';

function renderWithProviders(ui: React.ReactElement, initialEntries = ['/']) {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('PulseHR Frontend Auth & Organization Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Sign In form with proper autocomplete attributes and validates on submit', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'No session' } }), { status: 401 }),
    );

    renderWithProviders(<LoginPage />, ['/login']);

    const emailInput = await screen.findByLabelText(/work email/i);
    const passwordInput = screen.getByLabelText(/^password/i);

    expect(emailInput).toHaveAttribute('autocomplete', 'username');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');

    // Submit empty form shows validation error without disabling button
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/email address is required/i)).toBeInTheDocument();
  });

  it('renders Sign Up form with new-password rules above input and organization workspace fields', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'No session' } }), { status: 401 }),
    );

    renderWithProviders(<SignupPage />, ['/signup']);

    expect(await screen.findByText(/password requirements/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText(/organization name/i)).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders Team Directory CRUD table for authenticated tenant owner', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
      if (url.includes('/api/auth/refresh')) {
        return new Response(
          JSON.stringify({
            user: {
              id: 'u-1',
              email: 'owner@acme.io',
              fullName: 'Alice Owner',
              isActive: true,
              lastLoginAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            organizations: [
              {
                id: 'org-1',
                name: 'Acme Corp',
                slug: 'acme-corp',
                industry: 'Technology',
                size: '11-50',
                timezone: 'UTC',
                status: 'active',
                role: 'owner',
                membershipStatus: 'active',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
            activeOrganizationId: 'org-1',
            accessToken: 'test-token',
          }),
          { status: 200 },
        );
      }

      if (url.includes('/api/users')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'u-1',
                membershipId: 'm-1',
                organizationId: 'org-1',
                email: 'owner@acme.io',
                fullName: 'Alice Owner',
                role: 'owner',
                status: 'active',
                jobTitle: 'CEO',
                department: 'Executive',
                employeeCode: 'EMP-001',
                isActive: true,
                lastLoginAt: null,
                joinedAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              {
                id: 'u-2',
                membershipId: 'm-2',
                organizationId: 'org-1',
                email: 'bob@acme.io',
                fullName: 'Bob Engineer',
                role: 'employee',
                status: 'active',
                jobTitle: 'Senior Engineer',
                department: 'Engineering',
                employeeCode: 'EMP-002',
                isActive: true,
                lastLoginAt: null,
                joinedAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
            pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({}), { status: 404 });
    });

    renderWithProviders(<UsersPage />, ['/users']);

    await waitFor(() => {
      expect(screen.getByText('Bob Engineer')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /add user/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit bob engineer/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /remove bob engineer/i })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });
});
