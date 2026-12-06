import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { api, ApiClientError } from '../../api/client';
import { MemberStatus, OrgRole, TenantUserPublic } from '../../types/api';
import { validateEmail, validateFullName, validatePassword } from '../../utils/validation';
import { PasswordField } from '../auth/PasswordField';

interface UserFormDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  actorRole: OrgRole;
  user?: TenantUserPublic | null;
  onClose: () => void;
  onSaved: (savedUser: TenantUserPublic) => void;
}

const ALL_ROLES: { value: OrgRole; label: string }[] = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'hr_manager', label: 'HR Manager' },
  { value: 'manager', label: 'Manager' },
  { value: 'employee', label: 'Employee' },
];

const STATUS_OPTIONS: { value: MemberStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'invited', label: 'Invited' },
  { value: 'suspended', label: 'Suspended' },
];

export const UserFormDialog: React.FC<UserFormDialogProps> = ({
  open,
  mode,
  actorRole,
  user,
  onClose,
  onSaved,
}) => {
  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<OrgRole>('employee');
  const [status, setStatus] = useState<MemberStatus>('active');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');

  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && user) {
        setFullName(user.fullName);
        setEmail(user.email);
        setPassword('');
        setRole(user.role);
        setStatus(user.status);
        setJobTitle(user.jobTitle ?? '');
        setDepartment(user.department ?? '');
        setEmployeeCode(user.employeeCode ?? '');
      } else {
        setFullName('');
        setEmail('');
        setPassword('');
        setRole('employee');
        setStatus('active');
        setJobTitle('');
        setDepartment('');
        setEmployeeCode('');
      }
      setFullNameError(null);
      setEmailError(null);
      setPasswordError(null);
      setSubmitError(null);
    }
  }, [open, mode, user]);

  const assignableRoles = ALL_ROLES.filter((opt) => {
    if (opt.value === 'owner') return actorRole === 'owner';
    if (opt.value === 'admin') return actorRole === 'owner' || actorRole === 'admin';
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nErr = validateFullName(fullName);
    const eErr = validateEmail(email);
    const pErr = mode === 'create' ? validatePassword(password, true) : null;

    setFullNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);

    if (nErr) {
      fullNameRef.current?.focus();
      return;
    }
    if (eErr) {
      emailRef.current?.focus();
      return;
    }
    if (pErr) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const res = await api.users.create({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          status,
          jobTitle: jobTitle.trim() || null,
          department: department.trim() || null,
          employeeCode: employeeCode.trim() || null,
        });
        onSaved(res.user);
      } else if (user) {
        const res = await api.users.update(user.id, {
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          role,
          status,
          jobTitle: jobTitle.trim() || null,
          department: department.trim() || null,
          employeeCode: employeeCode.trim() || null,
        });
        onSaved(res.user);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Unable to save user. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="user-form-dialog-title"
    >
      <DialogTitle id="user-form-dialog-title" component="h1">
        {mode === 'create' ? 'Add Organization User' : `Edit ${user?.fullName ?? 'User'}`}
      </DialogTitle>
      <form method="post" noValidate onSubmit={handleSubmit}>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {submitError && (
              <Alert severity="error" role="alert">
                {submitError}
              </Alert>
            )}

            <TextField
              id="tenant-user-name"
              name="fullName"
              label="Full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fullNameError && !validateFullName(e.target.value)) setFullNameError(null);
              }}
              onBlur={() => setFullNameError(validateFullName(fullName))}
              error={Boolean(fullNameError)}
              helperText={fullNameError ?? undefined}
              required
              autoFocus
              fullWidth
              inputRef={fullNameRef}
              inputProps={{ autoComplete: 'name', enterKeyHint: 'next' }}
            />

            <TextField
              id="tenant-user-email"
              name="email"
              type="email"
              label="Work email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError && !validateEmail(e.target.value)) setEmailError(null);
              }}
              onBlur={() => setEmailError(validateEmail(email))}
              error={Boolean(emailError)}
              helperText={emailError ?? undefined}
              required
              fullWidth
              inputRef={emailRef}
              inputProps={{
                autoComplete: 'email',
                autoCorrect: 'off',
                autoCapitalize: 'none',
                spellCheck: false,
                enterKeyHint: 'next',
              }}
            />

            {mode === 'create' && (
              <PasswordField
                id="tenant-user-password"
                name="password"
                label="Initial password"
                value={password}
                onChange={(val) => {
                  setPassword(val);
                  if (passwordError && !validatePassword(val, true)) setPasswordError(null);
                }}
                onBlur={() => setPasswordError(validatePassword(password, true))}
                error={passwordError}
                autoComplete="new-password"
                showRules
                inputRef={passwordRef}
                enterKeyHint="next"
              />
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="tenant-user-role"
                name="role"
                select
                label="Role"
                value={role}
                onChange={(e) => setRole(e.target.value as OrgRole)}
                fullWidth
              >
                {assignableRoles.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                id="tenant-user-status"
                name="status"
                select
                label="Membership status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                fullWidth
              >
                {STATUS_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="tenant-user-job-title"
                name="jobTitle"
                label="Job title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                fullWidth
                inputProps={{ autoComplete: 'organization-title' }}
              />

              <TextField
                id="tenant-user-department"
                name="department"
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                fullWidth
              />
            </Stack>

            <TextField
              id="tenant-user-code"
              name="employeeCode"
              label="Employee code"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              helperText="Optional unique employee identifier within this organization (e.g. EMP-042)."
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button type="button" onClick={onClose} disabled={submitting} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'create' ? 'Add user' : 'Save changes'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
