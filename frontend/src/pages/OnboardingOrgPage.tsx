import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Container,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ApiClientError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SLUG_REGEX, slugify } from '../utils/validation';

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

export const OnboardingOrgPage: React.FC = () => {
  const { user, createOrganization, logout } = useAuth();
  const navigate = useNavigate();

  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [industry, setIndustry] = useState('');
  const [size, setSize] = useState('');
  const [jobTitle, setJobTitle] = useState('');

  const [nameError, setNameError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Create Organization | PulseHR';
  }, []);

  const validateNameField = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Organization name is required.';
    if (trimmed.length < 2) return 'Organization name must be at least 2 characters.';
    return null;
  };

  const validateSlugField = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (!SLUG_REGEX.test(trimmed)) {
      return 'Slug may only contain lowercase letters, numbers, and hyphens.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const nErr = validateNameField(name);
    const sErr = validateSlugField(slug);
    setNameError(nErr);
    setSlugError(sErr);

    if (nErr) {
      nameRef.current?.focus();
      return;
    }
    if (sErr) {
      slugRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await createOrganization({
        name: name.trim(),
        slug: slug.trim() || undefined,
        industry: industry || null,
        size: size || null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        jobTitle: jobTitle.trim() || null,
      });
      navigate('/users', { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to create organization.');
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
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Box>
                <Typography variant="overline" color="primary" fontWeight={700}>
                  Welcome, {user?.fullName}
                </Typography>
                <Typography variant="h1" component="h1" sx={{ mt: 0.5 }}>
                  Create your organization
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Every PulseHR workspace is isolated by organization. Create your first workspace to
                  start managing team members.
                </Typography>
              </Box>
              <Button type="button" color="inherit" size="small" onClick={() => logout()}>
                Sign out
              </Button>
            </Box>

            {submitError && (
              <Alert severity="error" role="alert">
                {submitError}
              </Alert>
            )}

            <form method="post" noValidate onSubmit={handleSubmit}>
              <Stack spacing={2.5}>
                <TextField
                  id="onboarding-org-name"
                  name="organizationName"
                  label="Organization name"
                  value={name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    if (!slugEdited) setSlug(slugify(val));
                    if (nameError && !validateNameField(val)) setNameError(null);
                  }}
                  onBlur={() => setNameError(validateNameField(name))}
                  error={Boolean(nameError)}
                  helperText={nameError ?? undefined}
                  required
                  autoFocus
                  fullWidth
                  inputRef={nameRef}
                  inputProps={{ autoComplete: 'organization', enterKeyHint: 'next' }}
                />

                <TextField
                  id="onboarding-org-slug"
                  name="organizationSlug"
                  label="Workspace slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    const val = e.target.value.toLowerCase();
                    setSlug(val);
                    if (slugError && !validateSlugField(val)) setSlugError(null);
                  }}
                  onBlur={() => setSlugError(validateSlugField(slug))}
                  error={Boolean(slugError)}
                  helperText={slugError ?? 'Unique URL identifier for your organization.'}
                  fullWidth
                  inputRef={slugRef}
                  inputProps={{
                    autoCorrect: 'off',
                    autoCapitalize: 'none',
                    spellCheck: false,
                  }}
                />

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField
                    id="onboarding-org-industry"
                    name="industry"
                    select
                    label="Industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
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
                    id="onboarding-org-size"
                    name="size"
                    select
                    label="Company size"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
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

                <TextField
                  id="onboarding-job-title"
                  name="jobTitle"
                  label="Your role / job title"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  fullWidth
                  inputProps={{ autoComplete: 'organization-title' }}
                />

                <Button type="submit" variant="contained" size="large" disabled={submitting}>
                  {submitting ? 'Creating workspace...' : 'Create workspace'}
                </Button>
              </Stack>
            </form>
          </Stack>
        </Paper>
      </Container>
    </Box>
  );
};
