import React, { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Container,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ApiClientError } from '../api/client';
import { PasswordField } from '../components/auth/PasswordField';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../utils/validation';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Sign In | PulseHR';
  }, []);

  const validatePasswordRequired = (val: string) => (!val ? 'Password is required.' : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const eErr = validateEmail(email);
    const pErr = validatePasswordRequired(password);
    setEmailError(eErr);
    setPasswordError(pErr);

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
      const session = await login({ email: email.trim().toLowerCase(), password });
      if (session.organizations.length === 0) {
        navigate('/onboarding/organization', { replace: true });
      } else {
        navigate('/users', { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'background.default',
        py: 4,
        px: 2,
      }}
    >
      <Container maxWidth="xs">
        <Paper sx={{ p: { xs: 3, sm: 4 }, borderRadius: 3 }}>
          <Stack spacing={3}>
            <Box>
              <Typography
                variant="overline"
                color="primary"
                fontWeight={700}
                letterSpacing={1.2}
              >
                PulseHR Platform
              </Typography>
              <Typography variant="h1" component="h1" sx={{ mt: 0.5 }}>
                Sign in to your account
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Manage your organization workspace and team directory.
              </Typography>
            </Box>

            {submitError && (
              <Alert severity="error" role="alert">
                {submitError}
              </Alert>
            )}

            <form method="post" noValidate onSubmit={handleSubmit}>
              <Stack spacing={2.5}>
                <TextField
                  id="login-email"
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
                  autoFocus
                  inputRef={emailRef}
                  inputProps={{
                    autoComplete: 'username',
                    autoCorrect: 'off',
                    autoCapitalize: 'none',
                    spellCheck: false,
                    enterKeyHint: 'next',
                  }}
                />

                <PasswordField
                  id="login-password"
                  name="password"
                  label="Password"
                  value={password}
                  onChange={(val) => {
                    setPassword(val);
                    if (passwordError && val) setPasswordError(null);
                  }}
                  onBlur={() => setPasswordError(validatePasswordRequired(password))}
                  error={passwordError}
                  autoComplete="current-password"
                  inputRef={passwordRef}
                  enterKeyHint="done"
                />

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={submitting}
                >
                  {submitting ? 'Signing in...' : 'Sign in'}
                </Button>
              </Stack>
            </form>

            <Typography variant="body2" color="text.secondary" textAlign="center">
              New to PulseHR?{' '}
              <Link component={RouterLink} to="/signup" fontWeight={600} underline="hover">
                Create an account
              </Link>
            </Typography>
          </Stack>
        </Paper>
      </Container>
    </Box>
  );
};
