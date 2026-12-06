import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { api, ApiClientError } from '../api/client';
import { PasswordField } from '../components/auth/PasswordField';
import { useAuth } from '../context/AuthContext';
import { validateEmail, validateFullName, validatePassword } from '../utils/validation';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const currentPwdRef = useRef<HTMLInputElement>(null);
  const newPwdRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [currentPwdError, setCurrentPwdError] = useState<string | null>(null);
  const [newPwdError, setNewPwdError] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'My Profile | PulseHR';
  }, []);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
    }
  }, [user]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);

    const nErr = validateFullName(fullName);
    const eErr = validateEmail(email);
    setFullNameError(nErr);
    setEmailError(eErr);

    if (nErr) {
      fullNameRef.current?.focus();
      return;
    }
    if (eErr) {
      emailRef.current?.focus();
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
      });
      setToast('Profile updated.');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setProfileError(err.message);
      } else {
        setProfileError('Failed to update profile.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);

    const cErr = !currentPassword ? 'Current password is required.' : null;
    const nErr = validatePassword(newPassword, true);
    setCurrentPwdError(cErr);
    setNewPwdError(nErr);

    if (cErr) {
      currentPwdRef.current?.focus();
      return;
    }
    if (nErr) {
      newPwdRef.current?.focus();
      return;
    }

    setSavingPwd(true);
    try {
      await api.auth.changePassword({ currentPassword, newPassword });
      await logout();
      navigate('/login');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setPwdError(err.message);
      } else {
        setPwdError('Failed to change password.');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h1" component="h1">
          My Profile
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Manage your personal account information and security credentials.
        </Typography>
      </Box>

      <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, maxWidth: 640 }}>
        <Typography variant="h2" component="h2" sx={{ mb: 2 }}>
          Account Details
        </Typography>

        {profileError && (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {profileError}
          </Alert>
        )}

        <form method="post" noValidate onSubmit={handleProfileSubmit}>
          <Stack spacing={2.5}>
            <TextField
              id="profile-full-name"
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
              fullWidth
              inputRef={fullNameRef}
              inputProps={{ autoComplete: 'name' }}
            />

            <TextField
              id="profile-email"
              name="email"
              type="email"
              label="Email address"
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
              }}
            />

            <Box>
              <Button type="submit" variant="contained" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save profile'}
              </Button>
            </Box>
          </Stack>
        </form>
      </Paper>

      <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, maxWidth: 640 }}>
        <Typography variant="h2" component="h2" sx={{ mb: 0.5 }}>
          Change Password
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          Changing your password will sign out active sessions across devices.
        </Typography>

        {pwdError && (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {pwdError}
          </Alert>
        )}

        <form method="post" noValidate onSubmit={handlePasswordSubmit}>
          <Stack spacing={2.5}>
            <PasswordField
              id="profile-current-password"
              name="currentPassword"
              label="Current password"
              value={currentPassword}
              onChange={(val) => {
                setCurrentPassword(val);
                if (currentPwdError && val) setCurrentPwdError(null);
              }}
              onBlur={() =>
                setCurrentPwdError(!currentPassword ? 'Current password is required.' : null)
              }
              error={currentPwdError}
              autoComplete="current-password"
              inputRef={currentPwdRef}
              enterKeyHint="next"
            />

            <PasswordField
              id="profile-new-password"
              name="newPassword"
              label="New password"
              value={newPassword}
              onChange={(val) => {
                setNewPassword(val);
                if (newPwdError && !validatePassword(val, true)) setNewPwdError(null);
              }}
              onBlur={() => setNewPwdError(validatePassword(newPassword, true))}
              error={newPwdError}
              autoComplete="new-password"
              showRules
              inputRef={newPwdRef}
              enterKeyHint="done"
            />

            <Box>
              <Button type="submit" variant="outlined" color="primary" disabled={savingPwd}>
                {savingPwd ? 'Updating...' : 'Update password'}
              </Button>
            </Box>
          </Stack>
        </form>
      </Paper>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        message={toast}
      />
    </Stack>
  );
};
