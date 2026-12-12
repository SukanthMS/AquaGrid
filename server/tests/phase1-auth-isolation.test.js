import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase1';
let app;
let superAdminToken;
let orgA;
let orgB;
let orgAAdminToken;
let residentToken;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const superAdmin = await User.create({
    name: 'Platform Super Admin',
    email: 'super@aquagrid.test',
    passwordHash: 'Password123',
    role: ROLES.SUPER_ADMIN,
    status: 'ACTIVE',
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: superAdmin.email, password: 'Password123' });
  superAdminToken = loginRes.body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Health check responds with 200', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

test('Super Admin can register two isolated organizations', async () => {
  const resA = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      name: 'Org Alpha',
      code: 'ALPHA',
      type: 'APARTMENT',
      address: '10 Alpha Way',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      contactEmail: 'alpha@test.com',
      contactNumber: '9999999901',
      adminUser: {
        name: 'Alpha Admin',
        email: 'admin.alpha@test.com',
        password: 'Password123',
      },
    });
  assert.equal(resA.status, 201);
  orgA = resA.body.data;

  const resB = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      name: 'Org Beta',
      code: 'BETA',
      type: 'GATED_COMMUNITY',
      address: '20 Beta Way',
      city: 'Pune',
      state: 'MH',
      postalCode: '411001',
      contactEmail: 'beta@test.com',
      contactNumber: '9999999902',
      adminUser: {
        name: 'Beta Admin',
        email: 'admin.beta@test.com',
        password: 'Password123',
      },
    });
  assert.equal(resB.status, 201);
  orgB = resB.body.data;

  const loginA = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin.alpha@test.com', password: 'Password123' });
  assert.equal(loginA.status, 200);
  orgAAdminToken = loginA.body.data.accessToken;
});

test('Resident registration via organization code works and enforces RBAC', async () => {
  const regRes = await request(app).post('/api/auth/register').send({
    name: 'Resident One',
    email: 'resident1@test.com',
    password: 'Password123',
    organizationCode: 'ALPHA',
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.data.user.role, ROLES.RESIDENT);
  assert.equal(regRes.body.data.user.passwordHash, undefined);
  residentToken = regRes.body.data.accessToken;

  // Resident must be denied super-admin and org-admin user listing
  const orgListRes = await request(app)
    .get('/api/organizations')
    .set('Authorization', `Bearer ${residentToken}`);
  assert.equal(orgListRes.status, 403);

  const usersListRes = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${residentToken}`);
  assert.equal(usersListRes.status, 403);
});

test('Organization isolation blocks cross-tenant queries and mutations', async () => {
  const betaAdmin = await User.findOne({ email: 'admin.beta@test.com' });
  assert.ok(betaAdmin);

  // Org Alpha admin trying to query Org Beta users via query param
  const crossQueryRes = await request(app)
    .get(`/api/users?organizationId=${orgB._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`);
  assert.equal(crossQueryRes.status, 403);

  // Org Alpha admin trying to suspend Org Beta admin
  const crossUpdateRes = await request(app)
    .put(`/api/users/${betaAdmin._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ status: 'SUSPENDED' });
  assert.equal(crossUpdateRes.status, 403);

  // Org Alpha admin listing own users only sees Alpha users
  const ownUsersRes = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${orgAAdminToken}`);
  assert.equal(ownUsersRes.status, 200);
  assert.ok(
    ownUsersRes.body.data.every((u) => u.organizationId._id === orgA._id)
  );
});

test('Cookie-based refresh token renewal works', async () => {
  const agent = request.agent(app);
  const loginRes = await agent
    .post('/api/auth/login')
    .send({ email: 'resident1@test.com', password: 'Password123' });
  assert.equal(loginRes.status, 200);

  const refreshRes = await agent.post('/api/auth/refresh');
  assert.equal(refreshRes.status, 200);
  assert.ok(refreshRes.body.data.accessToken);

  const meRes = await agent.get('/api/auth/me');
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.email, 'resident1@test.com');
});
