import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { Express } from 'express';
import request from 'supertest';
import { createApp } from '../app.js';
import { DbPool } from '../db/pool.js';
import { SEED_DEFAULT_PASSWORD, seedDatabase } from '../db/seed.js';
import { createTestDb } from './helpers/testDb.js';

describe('PulseHR Multi-Tenant Auth, Organization & User CRUD API', () => {
  let db: DbPool;
  let app: Express;

  beforeEach(async () => {
    db = await createTestDb();
    app = createApp(db);
  });

  after(async () => {
    await db?.end();
  });

  describe('Auth & Signup with Organization Creation', () => {
    it('signs up a user with an initial organization and authenticates /me', async () => {
      const signupRes = await request(app)
        .post('/api/auth/signup')
        .send({
          fullName: 'Alice Founder',
          email: 'alice@acme.io',
          password: 'Password1!',
          organization: {
            name: 'Acme Corporation',
            industry: 'Technology',
            size: '11-50',
          },
        });

      assert.equal(signupRes.status, 201);
      assert.equal(signupRes.body.user.email, 'alice@acme.io');
      assert.equal(signupRes.body.organizations.length, 1);
      assert.equal(signupRes.body.organizations[0].name, 'Acme Corporation');
      assert.equal(signupRes.body.organizations[0].slug, 'acme-corporation');
      assert.equal(signupRes.body.organizations[0].role, 'owner');
      assert.equal(signupRes.body.activeOrganizationId, signupRes.body.organizations[0].id);
      assert.ok(signupRes.body.accessToken);
      assert.ok(signupRes.headers['set-cookie']);

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${signupRes.body.accessToken}`);

      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.user.fullName, 'Alice Founder');
      assert.equal(meRes.body.organizations.length, 1);
    });

    it('rejects duplicate email signup with 409', async () => {
      await request(app).post('/api/auth/signup').send({
        fullName: 'Alice Founder',
        email: 'alice@acme.io',
        password: 'Password1!',
      });

      const dupRes = await request(app).post('/api/auth/signup').send({
        fullName: 'Alice Clone',
        email: 'ALICE@acme.io',
        password: 'Password1!',
      });

      assert.equal(dupRes.status, 409);
    });

    it('supports login, refresh token rotation, reuse detection, and logout', async () => {
      await request(app).post('/api/auth/signup').send({
        fullName: 'Bob Manager',
        email: 'bob@acme.io',
        password: 'Password1!',
        organization: { name: 'Beta Org' },
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'bob@acme.io',
        password: 'Password1!',
      });
      assert.equal(loginRes.status, 200);
      const cookieHeader = loginRes.headers['set-cookie'] as unknown as string[];
      assert.ok(cookieHeader);

      // Refresh with cookie
      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', cookieHeader);
      assert.equal(refreshRes.status, 200);
      assert.ok(refreshRes.body.accessToken);

      // Reusing old rotated refresh token must fail (reuse detection)
      const reuseRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', cookieHeader);
      assert.equal(reuseRes.status, 401);

      // Logout clears session
      const nextCookie = refreshRes.headers['set-cookie'] as unknown as string[];
      const logoutRes = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', nextCookie);
      assert.equal(logoutRes.status, 204);
    });
  });

  describe('Organizations & Multi-Tenant Isolation', () => {
    it('allows a user to create multiple organizations and switch active tenant', async () => {
      const signupRes = await request(app).post('/api/auth/signup').send({
        fullName: 'Carol Owner',
        email: 'carol@org.io',
        password: 'Password1!',
      });

      assert.equal(signupRes.status, 201);
      assert.equal(signupRes.body.organizations.length, 0);
      const token = signupRes.body.accessToken;

      const createOrg1 = await request(app)
        .post('/api/organizations')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'First Tenant', industry: 'Finance', size: '51-200' });

      assert.equal(createOrg1.status, 201);
      assert.equal(createOrg1.body.organization.role, 'owner');
      const org1Id = createOrg1.body.organization.id;

      const createOrg2 = await request(app)
        .post('/api/organizations')
        .set('Authorization', `Bearer ${createOrg1.body.accessToken}`)
        .send({ name: 'Second Tenant', slug: 'second-tenant' });

      assert.equal(createOrg2.status, 201);
      assert.equal(createOrg2.body.organizations.length, 2);
      const org2Id = createOrg2.body.organization.id;

      const switchRes = await request(app)
        .post(`/api/organizations/${org1Id}/switch`)
        .set('Authorization', `Bearer ${createOrg2.body.accessToken}`);

      assert.equal(switchRes.status, 200);
      assert.equal(switchRes.body.activeOrganizationId, org1Id);
      assert.notEqual(org2Id, org1Id);
    });

    it('strictly isolates users between Tenant A and Tenant B', async () => {
      const tenantARes = await request(app).post('/api/auth/signup').send({
        fullName: 'Admin A',
        email: 'admin-a@tenanta.com',
        password: 'Password1!',
        organization: { name: 'Tenant A' },
      });
      const tokenA = tenantARes.body.accessToken;
      const orgAId = tenantARes.body.activeOrganizationId;

      const tenantBRes = await request(app).post('/api/auth/signup').send({
        fullName: 'Admin B',
        email: 'admin-b@tenantb.com',
        password: 'Password1!',
        organization: { name: 'Tenant B' },
      });
      const tokenB = tenantBRes.body.accessToken;
      const orgBId = tenantBRes.body.activeOrganizationId;

      // Create employee in Tenant A
      const empARes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Organization-Id', orgAId)
        .send({
          fullName: 'Emp Alpha',
          email: 'emp@tenanta.com',
          password: 'Password1!',
          role: 'employee',
          jobTitle: 'Software Engineer',
          department: 'Engineering',
          employeeCode: 'EMP-001',
        });
      assert.equal(empARes.status, 201);
      const empAId = empARes.body.user.id;

      // Admin B cannot spoof X-Organization-Id for Tenant A
      const spoofRes = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tokenB}`)
        .set('X-Organization-Id', orgAId);
      assert.equal(spoofRes.status, 403);

      // Admin B listing Tenant B users does NOT see Tenant A's employee
      const listBRes = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${tokenB}`)
        .set('X-Organization-Id', orgBId);
      assert.equal(listBRes.status, 200);
      assert.equal(listBRes.body.items.length, 1);
      assert.equal(listBRes.body.items[0].email, 'admin-b@tenantb.com');

      // Admin B fetching Tenant A's employee by ID gets 404
      const getCrossRes = await request(app)
        .get(`/api/users/${empAId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .set('X-Organization-Id', orgBId);
      assert.equal(getCrossRes.status, 404);
    });
  });

  describe('Tenant User CRUD & RBAC Safeguards', () => {
    it('supports create, read, search/filter, update, and delete for organization users', async () => {
      const signupRes = await request(app).post('/api/auth/signup').send({
        fullName: 'Owner One',
        email: 'owner@company.com',
        password: 'Password1!',
        organization: { name: 'Company Inc' },
      });
      const ownerToken = signupRes.body.accessToken;
      const orgId = signupRes.body.activeOrganizationId;

      // Create HR Manager and Employee
      const hrRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId)
        .send({
          fullName: 'Hannah HR',
          email: 'hannah@company.com',
          password: 'Password1!',
          role: 'hr_manager',
          jobTitle: 'Head of People',
          department: 'Human Resources',
          employeeCode: 'HR-101',
        });
      assert.equal(hrRes.status, 201);

      const empRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId)
        .send({
          fullName: 'Evan Engineer',
          email: 'evan@company.com',
          password: 'Password1!',
          role: 'employee',
          jobTitle: 'Backend Developer',
          department: 'Engineering',
          employeeCode: 'ENG-202',
        });
      assert.equal(empRes.status, 201);
      const empId = empRes.body.user.id;

      // Search & Filter
      const searchRes = await request(app)
        .get('/api/users?search=evan&role=employee')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId);
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.items.length, 1);
      assert.equal(searchRes.body.items[0].employeeCode, 'ENG-202');

      // Update
      const updateRes = await request(app)
        .patch(`/api/users/${empId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId)
        .send({
          role: 'manager',
          jobTitle: 'Engineering Manager',
          status: 'active',
        });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.user.role, 'manager');
      assert.equal(updateRes.body.user.jobTitle, 'Engineering Manager');

      // Cannot demote the last active owner
      const ownerId = signupRes.body.user.id;
      const demoteOwnerRes = await request(app)
        .patch(`/api/users/${ownerId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId)
        .send({ role: 'admin' });
      assert.equal(demoteOwnerRes.status, 400);

      // Manager/Employee cannot create or delete users
      const empLoginRes = await request(app).post('/api/auth/login').send({
        email: 'evan@company.com',
        password: 'Password1!',
      });
      const mgrToken = empLoginRes.body.accessToken;
      const forbiddenCreate = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${mgrToken}`)
        .set('X-Organization-Id', orgId)
        .send({
          fullName: 'Unauthorized',
          email: 'unauth@company.com',
          password: 'Password1!',
          role: 'employee',
        });
      assert.equal(forbiddenCreate.status, 403);

      // Delete employee
      const delRes = await request(app)
        .delete(`/api/users/${empId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId);
      assert.equal(delRes.status, 204);

      const getDeleted = await request(app)
        .get(`/api/users/${empId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Organization-Id', orgId);
      assert.equal(getDeleted.status, 404);
    });

    it('updates profile, changes password, updates org settings, and adds existing user to second org', async () => {
      const signupRes = await request(app).post('/api/auth/signup').send({
        fullName: 'Dana Owner',
        email: 'dana@multi.io',
        password: 'Password1!',
        organization: { name: 'Multi Alpha' },
      });
      const token = signupRes.body.accessToken;
      const org1Id = signupRes.body.activeOrganizationId;

      // Update profile
      const profileRes = await request(app)
        .patch('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ fullName: 'Dana Updated' });
      assert.equal(profileRes.status, 200);
      assert.equal(profileRes.body.user.fullName, 'Dana Updated');

      // Update organization settings
      const orgUpdateRes = await request(app)
        .patch(`/api/organizations/${org1Id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ industry: 'Healthcare', size: '201-500' });
      assert.equal(orgUpdateRes.status, 200);
      assert.equal(orgUpdateRes.body.organization.industry, 'Healthcare');

      // Create second user in Org 1
      const memberRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Organization-Id', org1Id)
        .send({
          fullName: 'Shared Member',
          email: 'shared@multi.io',
          password: 'Password1!',
          role: 'employee',
        });
      assert.equal(memberRes.status, 201);

      // Create Org 2 and add the same global user without needing a new password
      const org2Res = await request(app)
        .post('/api/organizations')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Multi Beta' });
      assert.equal(org2Res.status, 201);
      const org2Id = org2Res.body.organization.id;

      const addExistingRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${org2Res.body.accessToken}`)
        .set('X-Organization-Id', org2Id)
        .send({
          fullName: 'Shared Member',
          email: 'shared@multi.io',
          role: 'admin',
        });
      assert.equal(addExistingRes.status, 201);
      assert.equal(addExistingRes.body.user.role, 'admin');

      // Change password and verify login with new password
      const pwdRes = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'Password1!', newPassword: 'NewPassword2@' });
      assert.equal(pwdRes.status, 200);

      const newLoginRes = await request(app).post('/api/auth/login').send({
        email: 'dana@multi.io',
        password: 'NewPassword2@',
      });
      assert.equal(newLoginRes.status, 200);
    });
  });

  describe('Database Seeding', () => {
    it('seeds demo organizations and users idempotently and supports login', async () => {
      const first = await seedDatabase(db);
      assert.equal(first.organizationsCreated, 2);
      assert.equal(first.usersCreated, 9);
      assert.equal(first.membershipsCreated, 10);

      // Re-running seed must be idempotent
      const second = await seedDatabase(db);
      assert.equal(second.organizationsCreated, 0);
      assert.equal(second.usersCreated, 0);
      assert.equal(second.membershipsCreated, 0);

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'alice@acme.io',
        password: SEED_DEFAULT_PASSWORD,
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.body.organizations.length, 2);

      const acmeOrg = loginRes.body.organizations.find(
        (o: { slug: string }) => o.slug === 'acme-tech',
      );
      assert.ok(acmeOrg);

      const usersRes = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
        .set('X-Organization-Id', acmeOrg.id);
      assert.equal(usersRes.status, 200);
      assert.equal(usersRes.body.items.length, 7);
    });
  });
});
