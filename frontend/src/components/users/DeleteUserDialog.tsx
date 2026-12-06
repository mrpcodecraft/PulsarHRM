import React, { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { api, ApiClientError } from '../../api/client';
import { TenantUserPublic } from '../../types/api';

interface DeleteUserDialogProps {
  open: boolean;
  user: TenantUserPublic | null;
  organizationName: string;
  onClose: () => void;
  onDeleted: (userId: string) => void;
}

export const DeleteUserDialog: React.FC<DeleteUserDialogProps> = ({
  open,
  user,
  organizationName,
  onClose,
  onDeleted,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await api.users.delete(user.id);
      onDeleted(user.id);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to remove user from organization.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby="delete-user-dialog-title"
    >
      <DialogTitle id="delete-user-dialog-title" component="h1">
        Remove User from Organization?
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" role="alert" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <DialogContentText>
          Are you sure you want to remove <strong>{user?.fullName}</strong> ({user?.email}) from{' '}
          <strong>{organizationName}</strong>? They will immediately lose access to this workspace.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button type="button" onClick={onClose} disabled={submitting} autoFocus color="inherit">
          Cancel
        </Button>
        <Button
          type="button"
          onClick={handleConfirm}
          disabled={submitting}
          variant="contained"
          color="error"
        >
          {submitting ? 'Removing...' : 'Remove user'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
