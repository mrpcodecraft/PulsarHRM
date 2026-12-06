import React, { useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Container,
  Divider,
  FormControlLabel,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ApiClientError } from '../api/client';
import { PasswordField } from '../components/auth/PasswordField';
import { useAuth } from '../context/AuthContext';
import { slugify, validateEmail, validateFullName, validatePassword } from '../utils/validation';

const ORG_SIZES = ['1-10', '11-50', '51-200', '201-500', '500+'];
const INDUSTRIES = [
  'Technology',
  'Finance',
  'Healthcare',
  'Education',
  'Manufacturing',
  'Retail',
  'Consulting',
  'Other',
];

export const SignupPage: React.FC = () => {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const orgNameRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [createOrgNow, setCreateOrgNow] = useState(true);
  const [orgName, setOrgName] = useState('');
  const [orgIndustry, setOrgIndustry] = useState('');
  const [orgSize, setOrgSize] = useState('');

  const [fullNameError, setFullNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [orgNameError, setOrgNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Create Account | PulseHR';
  }, []);

  const validateOrgName = (val: string) => {
    if (!createOrgNow) return null;
    const trimmed = val.trim();
    if (!trimmed) return 'Organization name is required.';
    if (trimmed.length < 2) return 'Organization name must be at least 2 characters.';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nErr = validateFullName(fullName);
    const eErr = validateEmail(email);
    const pErr = validatePassword(password, true);
    const oErr = validateOrgName(orgName);

    setFullNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    setOrgNameError(oErr);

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
    if (oErr) {
      orgNameRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const session = await signup({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        organization: createOrgNow
          ? {
              name: orgName.trim(),
              slug: slugify(orgName) || undefined,
              industry: orgIndustry || undefined,
              size: orgSize || undefined,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            }
          : undefined,
      });

      if (session.organizations.length === 0) {
        navigate('/onboarding/organization', { replace: true });
      } else {
        navigate('/users', { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Unable to create account right now. Please try again.');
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
      <Container maxWidth="sm">
        <Paper sx={{ p: { xs: 3, sm: 4 }, borderRadius: 3 }}>
          <Stack spacing={3}>
            <Box>
              <Typography variant="overline" color="primary" fontWeight={700} letterSpacing={1.2}>
                PulseHR Platform
              </Typography>
              <Typography variant="h1" component="h1" sx={{ mt: 0.5 }}>
                Create your account
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Set up your personal login and launch your organization HRM workspace.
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
                  id="signup-full-name"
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
                  autoFocus
                  inputRef={fullNameRef}
                  inputProps={{ autoComplete: 'name', enterKeyHint: 'next' }}
                />

                <TextField
                  id="signup-email"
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
                    autoComplete: 'username',
                    autoCorrect: 'off',
                    autoCapitalize: 'none',
                    spellCheck: false,
                    enterKeyHint: 'next',
                  }}
                />

                <PasswordField
                  id="signup-password"
                  name="password"
                  label="Password"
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
                  enterKeyHint={createOrgNow ? 'next' : 'done'}
                />

                <Divider />

                <FormControlLabel
                  control={
                    <Checkbox
                      checked={createOrgNow}
                      onChange={(e) => {
                        setCreateOrgNow(e.target.checked);
                        if (!e.target.checked) setOrgNameError(null);
                      }}
                    />
                  }
                  label="Create my organization workspace right now"
                />

                {createOrgNow && (
                  <Box
                    component="fieldset"
                    sx={{
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 2,
                      p: 2,
                      m: 0,
                    }}
                  >
                    <Typography component="legend" variant="subtitle2" fontWeight={600} sx={{ px: 1 }}>
                      Organization Workspace
                    </Typography>

                    <Stack spacing={2} sx={{ mt: 1 }}>
                      <TextField
                        id="signup-org-name"
                        name="organizationName"
                        label="Organization name"
                        value={orgName}
                        onChange={(e) => {
                          setOrgName(e.target.value);
                          if (orgNameError && !validateOrgName(e.target.value)) {
                            setOrgNameError(null);
                          }
                        }}
                        onBlur={() => setOrgNameError(validateOrgName(orgName))}
                        error={Boolean(orgNameError)}
                        helperText={
                          orgNameError ??
                          (orgName.trim()
                            ? `Workspace URL slug: ${slugify(orgName)}`
                            : 'You will be assigned as the organization owner.')
                        }
                        required
                        fullWidth
                        inputRef={orgNameRef}
                        inputProps={{ autoComplete: 'organization', enterKeyHint: 'done' }}
                      />

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          id="signup-org-industry"
                          name="industry"
                          select
                          label="Industry"
                          value={orgIndustry}
                          onChange={(e) => setOrgIndustry(e.target.value)}
                          fullWidth
                        >
                          <MenuItem value="">Not specified</MenuItem>
                          {INDUSTRIES.map((item) => (
                            <MenuItem key={item} value={item}>
                              {item}
                            </MenuItem>
                          ))}
                        </TextField>

                        <TextField
                          id="signup-org-size"
                          name="size"
                          select
                          label="Company size"
                          value={orgSize}
                          onChange={(e) => setOrgSize(e.target.value)}
                          fullWidth
                        >
                          <MenuItem value="">Not specified</MenuItem>
                          {ORG_SIZES.map((item) => (
                            <MenuItem key={item} value={item}>
                              {item} employees
                            </MenuItem>
                          ))}
                        </TextField>
                      </Stack>
                    </Stack>
                  </Box>
                )}

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={submitting}
                >
                  {submitting
                    ? 'Creating account...'
                    : createOrgNow
                      ? 'Create account & workspace'
                      : 'Create account'}
                </Button>
              </Stack>
            </form>

            <Typography variant="body2" color="text.secondary" textAlign="center">
              Already have an account?{' '}
              <Link component={RouterLink} to="/login" fontWeight={600} underline="hover">
                Sign in
              </Link>
            </Typography>
          </Stack>
        </Paper>
      </Container>
    </Box>
  );
};
