import React, { useState } from 'react';
import {
  Box,
  FormHelperText,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import RadioButtonUnchecked from '@mui/icons-material/RadioButtonUnchecked';
import { PASSWORD_PATTERN } from '../../utils/validation';

interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | null;
  autoComplete: 'current-password' | 'new-password';
  required?: boolean;
  showRules?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  enterKeyHint?: 'next' | 'done';
}

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { label: 'One uppercase letter', test: (v: string) => /[A-Z]/.test(v) },
  { label: 'One lowercase letter', test: (v: string) => /[a-z]/.test(v) },
  { label: 'One number', test: (v: string) => /\d/.test(v) },
  { label: 'One special character', test: (v: string) => /[\W_]/.test(v) },
];

export const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  error,
  autoComplete,
  required = true,
  showRules = false,
  inputRef,
  enterKeyHint = 'done',
}) => {
  const [showPassword, setShowPassword] = useState(false);

  const rulesId = `${id}-rules`;
  const errorId = `${id}-error`;
  const warningId = `${id}-toggle-warning`;

  const describedByIds: string[] = [];
  if (showRules) describedByIds.push(rulesId);
  if (error) describedByIds.push(errorId);

  return (
    <Box>
      {showRules && (
        <Box
          id={rulesId}
          sx={{
            mb: 1,
            p: 1.25,
            borderRadius: 1.5,
            bgcolor: error ? 'error.50' : '#f8fafc',
            border: '1px solid',
            borderColor: error ? 'error.light' : 'divider',
          }}
        >
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600,
              color: error ? 'error.main' : 'text.secondary',
              display: 'block',
              mb: 0.5,
            }}
          >
            Password requirements:
          </Typography>
          <List dense disablePadding aria-label="Password requirements">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(value);
              return (
                <ListItem key={rule.label} disableGutters sx={{ py: 0 }}>
                  <ListItemIcon sx={{ minWidth: 22 }}>
                    {met ? (
                      <CheckCircleOutline fontSize="inherit" color="success" aria-hidden="true" />
                    ) : (
                      <RadioButtonUnchecked
                        fontSize="inherit"
                        color={error ? 'error' : 'disabled'}
                        aria-hidden="true"
                      />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={rule.label}
                    primaryTypographyProps={{
                      variant: 'caption',
                      color: met ? 'success.dark' : error ? 'error.main' : 'text.secondary',
                    }}
                  />
                </ListItem>
              );
            })}
          </List>
        </Box>
      )}

      <TextField
        fullWidth
        id={id}
        name={name}
        label={label}
        type={showPassword ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        required={required}
        error={Boolean(error)}
        inputRef={inputRef}
        inputProps={{
          autoComplete,
          enterKeyHint,
          'aria-invalid': error ? 'true' : 'false',
          'aria-describedby': describedByIds.length > 0 ? describedByIds.join(' ') : undefined,
          ...(showRules ? { minLength: 8, pattern: PASSWORD_PATTERN } : {}),
        }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                aria-describedby={warningId}
                edge="end"
              >
                {showPassword ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          ),
        }}
      />
      <span
        id={warningId}
        style={{
          position: 'absolute',
          clipPath: 'inset(50%)',
          overflow: 'hidden',
          width: 1,
          height: 1,
          margin: -1,
          whiteSpace: 'nowrap',
        }}
      >
        Warning: toggling will display your password on the screen.
      </span>

      {error && (
        <FormHelperText id={errorId} error sx={{ mx: 1.75 }}>
          {error}
        </FormHelperText>
      )}
    </Box>
  );
};
