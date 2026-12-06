import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbConfig } from '../config/env.js';
import { MemberStatus, OrgRole } from '../types/index.js';
import { hashPassword } from '../utils/password.js';
import { runMigrations } from './migrate.js';
import { createDbPool, DbPool, withTransaction } from './pool.js';

export const SEED_DEFAULT_PASSWORD = 'Password123!';

interface SeedOrgSpec {
  name: string;
  slug: string;
  industry: string;
  size: string;
  timezone: string;
}

interface SeedUserSpec {
  email: string;
  fullName: string;
}

interface SeedMembershipSpec {
  orgSlug: string;
  userEmail: string;
  role: OrgRole;
  status: MemberStatus;
  jobTitle: string;
  department: string;
  employeeCode: string;
}

const SEED_ORGANIZATIONS: SeedOrgSpec[] = [
  {
    name: 'Acme Technologies',
    slug: 'acme-tech',
    industry: 'Technology',
    size: '51-200',
    timezone: 'America/New_York',
  },
  {
    name: 'Northstar Health',
    slug: 'northstar-health',
    industry: 'Healthcare',
    size: '201-500',
    timezone: 'America/Chicago',
  },
];

const SEED_USERS: SeedUserSpec[] = [
  { email: 'alice@acme.io', fullName: 'Alice Johnson' },
  { email: 'marcus@acme.io', fullName: 'Marcus Vance' },
  { email: 'priya@acme.io', fullName: 'Priya Patel' },
  { email: 'daniel@acme.io', fullName: 'Daniel Kim' },
  { email: 'sofia@acme.io', fullName: 'Sofia Rodriguez' },
  { email: 'liam@acme.io', fullName: "Liam O'Connor" },
  { email: 'noah@acme.io', fullName: 'Noah Brooks' },
  { email: 'elena@northstar.org', fullName: 'Elena Rostova' },
  { email: 'david@northstar.org', fullName: 'David Chen' },
];

const SEED_MEMBERSHIPS: SeedMembershipSpec[] = [
  {
    orgSlug: 'acme-tech',
    userEmail: 'alice@acme.io',
    role: 'owner',
    status: 'active',
    jobTitle: 'Chief Executive Officer',
    department: 'Executive',
    employeeCode: 'ACM-001',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'marcus@acme.io',
    role: 'admin',
    status: 'active',
    jobTitle: 'VP of Operations',
    department: 'Operations',
    employeeCode: 'ACM-002',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'priya@acme.io',
    role: 'hr_manager',
    status: 'active',
    jobTitle: 'People Operations Lead',
    department: 'Human Resources',
    employeeCode: 'ACM-003',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'daniel@acme.io',
    role: 'manager',
    status: 'active',
    jobTitle: 'Engineering Manager',
    department: 'Engineering',
    employeeCode: 'ACM-004',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'sofia@acme.io',
    role: 'employee',
    status: 'active',
    jobTitle: 'Senior Full-Stack Engineer',
    department: 'Engineering',
    employeeCode: 'ACM-005',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'liam@acme.io',
    role: 'employee',
    status: 'invited',
    jobTitle: 'Product Designer',
    department: 'Design',
    employeeCode: 'ACM-006',
  },
  {
    orgSlug: 'acme-tech',
    userEmail: 'noah@acme.io',
    role: 'employee',
    status: 'suspended',
    jobTitle: 'QA Analyst',
    department: 'Engineering',
    employeeCode: 'ACM-007',
  },
  {
    orgSlug: 'northstar-health',
    userEmail: 'elena@northstar.org',
    role: 'owner',
    status: 'active',
    jobTitle: 'Managing Director',
    department: 'Executive',
    employeeCode: 'NSH-001',
  },
  {
    orgSlug: 'northstar-health',
    userEmail: 'alice@acme.io',
    role: 'hr_manager',
    status: 'active',
    jobTitle: 'HR Advisor',
    department: 'Human Resources',
    employeeCode: 'NSH-002',
  },
  {
    orgSlug: 'northstar-health',
    userEmail: 'david@northstar.org',
    role: 'employee',
    status: 'active',
    jobTitle: 'Clinical Systems Specialist',
    department: 'IT',
    employeeCode: 'NSH-003',
  },
];

export interface SeedSummary {
  organizationsCreated: number;
  usersCreated: number;
  membershipsCreated: number;
}

export async function seedDatabase(pool: DbPool): Promise<SeedSummary> {
  const passwordHash = await hashPassword(SEED_DEFAULT_PASSWORD);

  return withTransaction(pool, async (tx) => {
    const orgIdsBySlug = new Map<string, string>();
    const userIdsByEmail = new Map<string, string>();
    let organizationsCreated = 0;
    let usersCreated = 0;
    let membershipsCreated = 0;

    for (const org of SEED_ORGANIZATIONS) {
      const existing = await tx.query<{ id: string }>(
        'SELECT id FROM organizations WHERE slug = $1 LIMIT 1',
        [org.slug],
      );
      if (existing.rows[0]) {
        orgIdsBySlug.set(org.slug, existing.rows[0].id);
        continue;
      }

      const orgId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO organizations (id, name, slug, industry, size, timezone)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orgId, org.name, org.slug, org.industry, org.size, org.timezone],
      );
      orgIdsBySlug.set(org.slug, orgId);
      organizationsCreated += 1;
    }

    for (const user of SEED_USERS) {
      const normalizedEmail = user.email.toLowerCase();
      const existing = await tx.query<{ id: string }>(
        'SELECT id FROM users WHERE email = $1 LIMIT 1',
        [normalizedEmail],
      );
      if (existing.rows[0]) {
        userIdsByEmail.set(normalizedEmail, existing.rows[0].id);
        continue;
      }

      const userId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name)
         VALUES ($1, $2, $3, $4)`,
        [userId, normalizedEmail, passwordHash, user.fullName],
      );
      userIdsByEmail.set(normalizedEmail, userId);
      usersCreated += 1;
    }

    for (const m of SEED_MEMBERSHIPS) {
      const orgId = orgIdsBySlug.get(m.orgSlug);
      const userId = userIdsByEmail.get(m.userEmail.toLowerCase());
      if (!orgId || !userId) continue;

      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM organization_members
         WHERE organization_id = $1 AND user_id = $2
         LIMIT 1`,
        [orgId, userId],
      );
      if (existing.rows[0]) continue;

      const memberId = crypto.randomUUID();
      await tx.query(
        `INSERT INTO organization_members (
           id, organization_id, user_id, role, status, job_title, department, employee_code
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [memberId, orgId, userId, m.role, m.status, m.jobTitle, m.department, m.employeeCode],
      );
      membershipsCreated += 1;
    }

    return { organizationsCreated, usersCreated, membershipsCreated };
  });
}

const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const pool = createDbPool(dbConfig);
  runMigrations(pool)
    .then(async (applied) => {
      if (applied.length > 0) {
        console.log(`Applied migrations: ${applied.join(', ')}`);
      }
      const summary = await seedDatabase(pool);
      console.log(
        `Seed complete: ${summary.organizationsCreated} organizations, ${summary.usersCreated} users, ${summary.membershipsCreated} memberships created.`,
      );
      console.log(`Demo login: alice@acme.io / ${SEED_DEFAULT_PASSWORD}`);
      await pool.end();
    })
    .catch(async (err) => {
      console.error('Database seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
