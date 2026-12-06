import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/\d/, 'Password must contain at least one number')
  .regex(/[\W_]/, 'Password must contain at least one special character');

export const orgRoleSchema = z.enum(['owner', 'admin', 'hr_manager', 'manager', 'employee']);
export const memberStatusSchema = z.enum(['active', 'invited', 'suspended']);

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
  email: z.string().trim().email('Valid email address is required').max(255),
  password: passwordSchema,
  organization: z
    .object({
      name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(150),
      slug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
        .min(2)
        .max(80)
        .optional(),
      industry: z.string().trim().max(100).optional(),
      size: z.string().trim().max(50).optional(),
      timezone: z.string().trim().max(64).optional(),
    })
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
  organizationId: z.string().uuid().optional(),
});

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(255).optional(),
  })
  .refine((v) => v.fullName !== undefined || v.email !== undefined, {
    message: 'At least one field must be provided',
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(150),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(80)
    .optional(),
  industry: z.string().trim().max(100).optional().nullable(),
  size: z.string().trim().max(50).optional().nullable(),
  timezone: z.string().trim().max(64).optional(),
  jobTitle: z.string().trim().max(120).optional().nullable(),
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    industry: z.string().trim().max(100).optional().nullable(),
    size: z.string().trim().max(50).optional().nullable(),
    timezone: z.string().trim().max(64).optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.industry !== undefined ||
      v.size !== undefined ||
      v.timezone !== undefined,
    { message: 'At least one field must be provided' },
  );

export const orgIdParamSchema = z.object({
  orgId: z.string().uuid('Invalid organization ID'),
});

export const userIdParamSchema = z.object({
  userId: z.string().uuid('Invalid user ID'),
});

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: orgRoleSchema.optional(),
  status: memberStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createTenantUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
  email: z.string().trim().email('Valid email is required').max(255),
  password: passwordSchema.optional(),
  role: orgRoleSchema.default('employee'),
  status: memberStatusSchema.default('active'),
  jobTitle: z.string().trim().max(120).optional().nullable(),
  department: z.string().trim().max(120).optional().nullable(),
  employeeCode: z.string().trim().max(50).optional().nullable(),
});

export const updateTenantUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(255).optional(),
    role: orgRoleSchema.optional(),
    status: memberStatusSchema.optional(),
    jobTitle: z.string().trim().max(120).optional().nullable(),
    department: z.string().trim().max(120).optional().nullable(),
    employeeCode: z.string().trim().max(50).optional().nullable(),
  })
  .refine((v) => Object.values(v).some((val) => val !== undefined), {
    message: 'At least one field must be provided',
  });
