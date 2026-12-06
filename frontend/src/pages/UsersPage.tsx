import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Grid2,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { api, ApiClientError } from '../api/client';
import { DeleteUserDialog } from '../components/users/DeleteUserDialog';
import { UserFormDialog } from '../components/users/UserFormDialog';
import { useAuth } from '../context/AuthContext';
import { MemberStatus, OrgRole, TenantUserPublic } from '../types/api';

const ROLE_CONFIG: Record<OrgRole, { label: string; color: 'primary' | 'secondary' | 'info' | 'warning' | 'default' }> = {
  owner: { label: 'Owner', color: 'primary' },
  admin: { label: 'Admin', color: 'secondary' },
  hr_manager: { label: 'HR Manager', color: 'info' },
  manager: { label: 'Manager', color: 'warning' },
  employee: { label: 'Employee', color: 'default' },
};

const STATUS_CONFIG: Record<MemberStatus, { label: string; color: 'success' | 'warning' | 'error' }> = {
  active: { label: 'Active', color: 'success' },
  invited: { label: 'Invited', color: 'warning' },
  suspended: { label: 'Suspended', color: 'error' },
};

export const UsersPage: React.FC = () => {
  const { activeOrganization, user: currentUser } = useAuth();

  const [users, setUsers] = useState<TenantUserPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0); // MUI 0-indexed
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<OrgRole | ''>('');
  const [statusFilter, setStatusFilter] = useState<MemberStatus | ''>('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [selectedUser, setSelectedUser] = useState<TenantUserPublic | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TenantUserPublic | null>(null);

  useEffect(() => {
    document.title = activeOrganization
      ? `Team Directory - ${activeOrganization.name} | PulseHR`
      : 'Team Directory | PulseHR';
  }, [activeOrganization]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchUsers = useCallback(async () => {
    if (!activeOrganization) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.users.list({
        search: debouncedSearch || undefined,
        role: roleFilter,
        status: statusFilter,
        page: page + 1,
        limit: rowsPerPage,
      });
      setUsers(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to load organization users.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeOrganization, debouncedSearch, roleFilter, statusFilter, page, rowsPerPage]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const actorRole = activeOrganization?.role ?? 'employee';
  const canManageUsers =
    actorRole === 'owner' || actorRole === 'admin' || actorRole === 'hr_manager';

  const canModifyRow = (target: TenantUserPublic): boolean => {
    if (!canManageUsers) return false;
    if (target.role === 'owner' && actorRole !== 'owner') return false;
    if (target.role === 'admin' && actorRole !== 'owner' && actorRole !== 'admin') return false;
    return true;
  };

  const activeCount = users.filter((u) => u.status === 'active').length;
  const invitedCount = users.filter((u) => u.status === 'invited').length;

  const openCreate = () => {
    setFormMode('create');
    setSelectedUser(null);
    setFormOpen(true);
  };

  const openEdit = (member: TenantUserPublic) => {
    setFormMode('edit');
    setSelectedUser(member);
    setFormOpen(true);
  };

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h1" component="h1">
            Team Directory
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Manage members, roles, and employment details for{' '}
            <strong>{activeOrganization?.name}</strong>.
          </Typography>
        </Box>

        {canManageUsers && (
          <Button type="button" variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Add user
          </Button>
        )}
      </Box>

      <Grid2 container spacing={2}>
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <Paper sx={{ p: 2.25 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              TOTAL IN DIRECTORY
            </Typography>
            <Typography variant="h2" sx={{ mt: 0.5 }}>
              {total}
            </Typography>
          </Paper>
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <Paper sx={{ p: 2.25 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              ACTIVE (CURRENT PAGE)
            </Typography>
            <Typography variant="h2" color="success.main" sx={{ mt: 0.5 }}>
              {activeCount}
            </Typography>
          </Paper>
        </Grid2>
        <Grid2 size={{ xs: 12, sm: 4 }}>
          <Paper sx={{ p: 2.25 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              INVITED (CURRENT PAGE)
            </Typography>
            <Typography variant="h2" color="warning.main" sx={{ mt: 0.5 }}>
              {invitedCount}
            </Typography>
          </Paper>
        </Grid2>
      </Grid2>

      <Paper sx={{ p: 2 }}>
        <Box
          role="search"
          aria-label="Filter team directory"
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            gap: 2,
            alignItems: { md: 'center' },
          }}
        >
          <TextField
            id="users-search"
            name="search"
            type="search"
            size="small"
            label="Search users"
            placeholder="Name, email, title, department, or code..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            sx={{ flex: 1 }}
            inputProps={{
              autoCorrect: 'off',
              autoCapitalize: 'none',
              spellCheck: false,
              enterKeyHint: 'search',
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" aria-hidden="true" />
                </InputAdornment>
              ),
            }}
          />

          <TextField
            id="users-role-filter"
            select
            size="small"
            label="Role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as OrgRole | '');
              setPage(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">All roles</MenuItem>
            <MenuItem value="owner">Owner</MenuItem>
            <MenuItem value="admin">Admin</MenuItem>
            <MenuItem value="hr_manager">HR Manager</MenuItem>
            <MenuItem value="manager">Manager</MenuItem>
            <MenuItem value="employee">Employee</MenuItem>
          </TextField>

          <TextField
            id="users-status-filter"
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as MemberStatus | '');
              setPage(0);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">All statuses</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="invited">Invited</MenuItem>
            <MenuItem value="suspended">Suspended</MenuItem>
          </TextField>
        </Box>
      </Paper>

      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}

      <Paper sx={{ overflow: 'hidden' }}>
        <TableContainer
          tabIndex={0}
          role="region"
          aria-labelledby="users-table-caption"
          sx={{ maxHeight: 560 }}
        >
          <Table stickyHeader aria-label="Organization users">
            <caption
              id="users-table-caption"
              style={{
                position: 'absolute',
                clipPath: 'inset(50%)',
                overflow: 'hidden',
                width: 1,
                height: 1,
                whiteSpace: 'nowrap',
              }}
            >
              Directory of users in {activeOrganization?.name ?? 'organization'}
            </caption>
            <TableHead>
              <TableRow>
                <TableCell component="th" scope="col">
                  Employee
                </TableCell>
                <TableCell component="th" scope="col">
                  Role
                </TableCell>
                <TableCell component="th" scope="col">
                  Department &amp; Title
                </TableCell>
                <TableCell component="th" scope="col">
                  Code
                </TableCell>
                <TableCell component="th" scope="col">
                  Status
                </TableCell>
                {canManageUsers && (
                  <TableCell component="th" scope="col" align="right">
                    Actions
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading && users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canManageUsers ? 6 : 5} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      Loading team members...
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canManageUsers ? 6 : 5} align="center" sx={{ py: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      No users match the current filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                users.map((member) => {
                  const roleMeta = ROLE_CONFIG[member.role];
                  const statusMeta = STATUS_CONFIG[member.status];
                  const modifiable = canModifyRow(member);
                  const isSelfOwner = member.id === currentUser?.id && member.role === 'owner';

                  return (
                    <TableRow key={member.id} hover>
                      <TableCell component="th" scope="row">
                        <Stack direction="row" spacing={1.5} alignItems="center">
                          <Avatar
                            sx={{
                              width: 34,
                              height: 34,
                              bgcolor: 'primary.light',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                          >
                            {member.fullName
                              .split(/\s+/)
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((p) => p[0]?.toUpperCase() ?? '')
                              .join('')}
                          </Avatar>
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {member.fullName}
                              {member.id === currentUser?.id ? ' (You)' : ''}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {member.email}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>

                      <TableCell>
                        <Chip
                          size="small"
                          label={roleMeta.label}
                          color={roleMeta.color}
                          variant={roleMeta.color === 'default' ? 'outlined' : 'filled'}
                        />
                      </TableCell>

                      <TableCell>
                        <Typography variant="body2">
                          {member.jobTitle || '—'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {member.department || 'No department'}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Typography variant="body2" color="text.secondary" fontFamily="monospace">
                          {member.employeeCode || '—'}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Chip
                          size="small"
                          label={statusMeta.label}
                          color={statusMeta.color}
                          variant="outlined"
                        />
                      </TableCell>

                      {canManageUsers && (
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                            <Tooltip title={modifiable ? 'Edit user' : 'Insufficient permissions'}>
                              <span>
                                <IconButton
                                  type="button"
                                  size="small"
                                  aria-label={`Edit ${member.fullName}`}
                                  disabled={!modifiable}
                                  onClick={() => openEdit(member)}
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>

                            <Tooltip
                              title={
                                isSelfOwner
                                  ? 'Owners cannot remove themselves'
                                  : modifiable
                                    ? 'Remove user'
                                    : 'Insufficient permissions'
                              }
                            >
                              <span>
                                <IconButton
                                  type="button"
                                  size="small"
                                  color="error"
                                  aria-label={`Remove ${member.fullName}`}
                                  disabled={!modifiable || isSelfOwner}
                                  onClick={() => setDeleteTarget(member)}
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={(_e, nextPage) => setPage(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[10, 20, 50]}
        />
      </Paper>

      <UserFormDialog
        open={formOpen}
        mode={formMode}
        actorRole={actorRole}
        user={selectedUser}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          setToast(
            formMode === 'create'
              ? `${saved.fullName} was added to ${activeOrganization?.name}.`
              : `${saved.fullName}'s details were updated.`,
          );
          fetchUsers();
        }}
      />

      <DeleteUserDialog
        open={Boolean(deleteTarget)}
        user={deleteTarget}
        organizationName={activeOrganization?.name ?? 'this organization'}
        onClose={() => setDeleteTarget(null)}
        onDeleted={() => {
          setToast('User was removed from the organization.');
          fetchUsers();
        }}
      />

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        message={toast}
      />
    </Stack>
  );
};
