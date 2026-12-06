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
import { ApiClientError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { SLUG_REGEX, slugify } from '../../utils/validation';

interface CreateOrganizationDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (orgName: string) => void;
}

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

export const CreateOrganizationDialog: React.FC<CreateOrganizationDialogProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const { createOrganization } = useAuth();
  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [industry, setIndustry] = useState('');
  const [size, setSize] = useState('');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [jobTitle, setJobTitle] = useState('');

  const [nameError, setNameError] = useState<string | null>(null);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setSlug('');
      setSlugEdited(false);
      setIndustry('');
      setSize('');
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
      setJobTitle('');
      setNameError(null);
      setSlugError(null);
      setSubmitError(null);
    }
  }, [open]);

  const validateNameField = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Organization name is required.';
    if (trimmed.length < 2) return 'Organization name must be at least 2 characters.';
    return null;
  };

  const validateSlugField = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return null; // optional; auto-generated on server if blank
    if (!SLUG_REGEX.test(trimmed)) {
      return 'Slug may only contain lowercase letters, numbers, and hyphens.';
    }
    return null;
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugEdited) {
      setSlug(slugify(val));
    }
    if (nameError) {
      const err = validateNameField(val);
      if (!err) setNameError(null);
    }
  };

  const handleSlugChange = (val: string) => {
    setSlugEdited(true);
    setSlug(val.toLowerCase());
    if (slugError) {
      const err = validateSlugField(val.toLowerCase());
      if (!err) setSlugError(null);
    }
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
      const org = await createOrganization({
        name: name.trim(),
        slug: slug.trim() || undefined,
        industry: industry || null,
        size: size || null,
        timezone: timezone.trim() || 'UTC',
        jobTitle: jobTitle.trim() || null,
      });
      onCreated?.(org.name);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Unable to create organization. Please try again.');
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
      aria-labelledby="create-org-dialog-title"
    >
      <DialogTitle id="create-org-dialog-title" component="h1">
        Create New Organization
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
              id="new-org-name"
              name="organizationName"
              label="Organization name"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              onBlur={() => setNameError(validateNameField(name))}
              error={Boolean(nameError)}
              helperText={nameError ?? 'Your company or workspace display name.'}
              required
              autoFocus
              fullWidth
              inputRef={nameRef}
              inputProps={{ autoComplete: 'organization', enterKeyHint: 'next' }}
            />

            <TextField
              id="new-org-slug"
              name="organizationSlug"
              label="Workspace slug"
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              onBlur={() => setSlugError(validateSlugField(slug))}
              error={Boolean(slugError)}
              helperText={slugError ?? 'Unique URL identifier (lowercase letters, numbers, hyphens).'}
              fullWidth
              inputRef={slugRef}
              inputProps={{
                autoCorrect: 'off',
                autoCapitalize: 'none',
                spellCheck: false,
                enterKeyHint: 'next',
              }}
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="new-org-industry"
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
                id="new-org-size"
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

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id="new-org-job-title"
                name="jobTitle"
                label="Your role / job title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                helperText="Optional (defaults to Founder / Owner)."
                fullWidth
                inputProps={{ autoComplete: 'organization-title' }}
              />

              <TextField
                id="new-org-timezone"
                name="timezone"
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                fullWidth
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button type="button" onClick={onClose} disabled={submitting} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? 'Creating...' : 'Create organization'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
