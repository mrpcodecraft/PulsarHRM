import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddBusinessIcon from '@mui/icons-material/AddBusiness';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { ApiClientError } from '../api/client';
import { CreateOrganizationDialog } from '../components/organizations/CreateOrganizationDialog';
import { useAuth } from '../context/AuthContext';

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

export const OrganizationSettingsPage: React.FC = () => {
  const {
    activeOrganization,
    organizations,
    updateOrganization,
    switchOrganization,
  } = useAuth();

  const nameRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(activeOrganization?.name ?? '');
  const [industry, setIndustry] = useState(activeOrganization?.industry ?? '');
  const [size, setSize] = useState(activeOrganization?.size ?? '');
  const [timezone, setTimezone] = useState(activeOrganization?.timezone ?? 'UTC');

  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    document.title = 'Organization Settings | PulseHR';
  }, []);

  useEffect(() => {
    if (activeOrganization) {
      setName(activeOrganization.name);
      setIndustry(activeOrganization.industry ?? '');
      setSize(activeOrganization.size ?? '');
      setTimezone(activeOrganization.timezone ?? 'UTC');
      setNameError(null);
      setSubmitError(null);
    }
  }, [activeOrganization]);

  const canEdit =
    activeOrganization?.role === 'owner' || activeOrganization?.role === 'admin';

  const validateNameField = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Organization name is required.';
    if (trimmed.length < 2) return 'Organization name must be at least 2 characters.';
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrganization) return;
    setSubmitError(null);

    const err = validateNameField(name);
    setNameError(err);
    if (err) {
      nameRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await updateOrganization(activeOrganization.id, {
        name: name.trim(),
        industry: industry || null,
        size: size || null,
        timezone: timezone.trim() || 'UTC',
      });
      setToast('Organization settings saved.');
    } catch (eObj) {
      if (eObj instanceof ApiClientError) {
        setSubmitError(eObj.message);
      } else {
        setSubmitError('Unable to update organization settings.');
      }
    } finally {
      setSaving(false);
    }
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
            Organization Settings
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Configure tenant workspace metadata or create additional organizations.
          </Typography>
        </Box>

        <Button
          type="button"
          variant="contained"
          startIcon={<AddBusinessIcon />}
          onClick={() => setCreateOpen(true)}
        >
          New Organization
        </Button>
      </Box>

      <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, maxWidth: 720 }}>
        <Typography variant="h2" component="h2" sx={{ mb: 0.5 }}>
          Active Workspace: {activeOrganization?.name}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Slug: <code>{activeOrganization?.slug}</code> &middot; Your role:{' '}
          <strong>{activeOrganization?.role}</strong>
        </Typography>

        {!canEdit && (
          <Alert severity="info" sx={{ mb: 2.5 }}>
            Only organization owners and admins can edit workspace settings.
          </Alert>
        )}

        {submitError && (
          <Alert severity="error" role="alert" sx={{ mb: 2.5 }}>
            {submitError}
          </Alert>
        )}

        <form method="post" noValidate onSubmit={handleSave}>
          <Stack spacing={2.5}>
            <TextField
              id="org-settings-name"
              name="name"
              label="Organization name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError && !validateNameField(e.target.value)) setNameError(null);
              }}
              onBlur={() => setNameError(validateNameField(name))}
              error={Boolean(nameError)}
              helperText={nameError ?? undefined}
              disabled={!canEdit}
              required
              fullWidth
              inputRef={nameRef}
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="org-settings-industry"
                name="industry"
                select
                label="Industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                disabled={!canEdit}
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
                id="org-settings-size"
                name="size"
                select
                label="Company size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                disabled={!canEdit}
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
              id="org-settings-timezone"
              name="timezone"
              label="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              disabled={!canEdit}
              fullWidth
            />

            {canEdit && (
              <Box>
                <Button type="submit" variant="contained" disabled={saving}>
                  {saving ? 'Saving...' : 'Save changes'}
                </Button>
              </Box>
            )}
          </Stack>
        </form>
      </Paper>

      <Paper sx={{ p: { xs: 2.5, sm: 3.5 }, maxWidth: 720 }}>
        <Typography variant="h2" component="h2" sx={{ mb: 2 }}>
          Your Organizations ({organizations.length})
        </Typography>
        <Stack divider={<Divider />} spacing={1.5}>
          {organizations.map((org) => {
            const isActive = org.id === activeOrganization?.id;
            return (
              <Box
                key={org.id}
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                  pt: 1,
                }}
              >
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="subtitle1" fontWeight={600}>
                      {org.name}
                    </Typography>
                    {isActive && <Chip size="small" label="Active" color="primary" />}
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    Slug: {org.slug} &middot; Role: {org.role}
                  </Typography>
                </Box>

                {!isActive && (
                  <Button
                    type="button"
                    size="small"
                    variant="outlined"
                    startIcon={<SwapHorizIcon />}
                    onClick={async () => {
                      await switchOrganization(org.id);
                      setToast(`Switched active workspace to ${org.name}.`);
                    }}
                  >
                    Switch
                  </Button>
                )}
              </Box>
            );
          })}
        </Stack>
      </Paper>

      <CreateOrganizationDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(orgName) => setToast(`Created and switched to ${orgName}.`)}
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
