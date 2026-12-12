import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { User } from '../models/User.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTank } from '../models/WaterTank.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_audit';
let app;
let superAdminToken;
let orgA;
let orgB;
let orgAAdminToken;
let orgBAdminToken;
let buildingBId;
let householdBId;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  await User.create({
    name: 'Audit Super Admin',
    email: 'super@audit.test',
    passwordHash: 'Password123',
    role: ROLES.SUPER_ADMIN,
  });

  superAdminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'super@audit.test', password: 'Password123' })
  ).body.data.accessToken;

  const rA = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      name: 'Audit Org A',
      code: 'AUDA',
      type: 'APARTMENT',
      address: '1 A St',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      contactEmail: 'a@audit.test',
      contactNumber: '9000000001',
      adminUser: { name: 'Admin A', email: 'adminA@audit.test', password: 'Password123' },
    });
  orgA = rA.body.data;

  const rB = await request(app)
    .post('/api/organizations')
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({
      name: 'Audit Org B',
      code: 'AUDB',
      type: 'APARTMENT',
      address: '2 B St',
      city: 'Pune',
      state: 'MH',
      postalCode: '411001',
      contactEmail: 'b@audit.test',
      contactNumber: '9000000002',
      adminUser: { name: 'Admin B', email: 'adminB@audit.test', password: 'Password123' },
    });
  orgB = rB.body.data;

  orgAAdminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'adminA@audit.test', password: 'Password123' })
  ).body.data.accessToken;
  orgBAdminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'adminB@audit.test', password: 'Password123' })
  ).body.data.accessToken;

  const bB = await request(app)
    .post('/api/buildings')
    .set('Authorization', `Bearer ${orgBAdminToken}`)
    .send({ name: 'B Tower', code: 'BT1', totalFloors: 3 });
  buildingBId = bB.body.data._id;

  const hB = await request(app)
    .post('/api/households')
    .set('Authorization', `Bearer ${orgBAdminToken}`)
    .send({ buildingId: buildingBId, householdNumber: 'B-101', floor: 'Floor 1', occupantsCount: 2 });
  householdBId = hB.body.data._id;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Security: Expired JWT rejected, refresh rotation & reuse detection invalidate session', async () => {
  const adminA = await User.findOne({ email: 'adminA@audit.test' });
  const expiredToken = jwt.sign(
    { sub: adminA._id.toString(), role: adminA.role, organizationId: orgA._id },
    env.JWT_ACCESS_SECRET,
    { expiresIn: -10 }
  );
  const expRes = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${expiredToken}`);
  assert.equal(expRes.status, 401);

  // Login via agent to get refresh cookie
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'adminA@audit.test', password: 'Password123' });

  // Capture old cookie before rotating
  const cookies1 = agent.jar.getCookies({ domain: '127.0.0.1', path: '/' });
  const oldRefreshCookie = cookies1.find((c) => c.name === 'aquagrid_refresh_token');
  assert.ok(oldRefreshCookie);

  // Legitimate refresh rotation succeeds
  const rotRes = await agent.post('/api/auth/refresh');
  assert.equal(rotRes.status, 200);

  // Replaying old refresh token detects reuse & revokes active session
  const reuseRes = await request(app)
    .post('/api/auth/refresh')
    .set('Cookie', `aquagrid_refresh_token=${oldRefreshCookie.value}`);
  assert.equal(reuseRes.status, 401);

  // Active session is now invalidated even for the newer refresh cookie
  const postReuseRes = await agent.post('/api/auth/refresh');
  assert.equal(postReuseRes.status, 401);

  // Logout clears cookies even without valid access token
  const logoutRes = await agent.post('/api/auth/logout');
  assert.equal(logoutRes.status, 200);
});

test('Security: Suspended organization blocks refresh token renewal', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: 'adminB@audit.test', password: 'Password123' });

  await request(app)
    .put(`/api/organizations/${orgB._id}`)
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({ status: 'SUSPENDED' });

  const refreshBlocked = await agent.post('/api/auth/refresh');
  assert.equal(refreshBlocked.status, 403);

  // Re-activate Org B for remaining tests
  await request(app)
    .put(`/api/organizations/${orgB._id}`)
    .set('Authorization', `Bearer ${superAdminToken}`)
    .send({ status: 'ACTIVE' });
});

test('Security: Cross-org IDOR reference injection blocked on meters, tanks, tariffs & users', async () => {
  const bA = (
    await request(app)
      .post('/api/buildings')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'A Tower', code: 'AT1', totalFloors: 4 })
  ).body.data;

  const mA = (
    await request(app)
      .post('/api/meters')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({
        meterCode: 'MTR-A1',
        serialNumber: 'SN-A1',
        meterType: 'HOUSEHOLD',
        buildingId: bA._id,
        initialReading: 0,
      })
  ).body.data;

  // Org A admin attempting to link Org B building/household onto Org A meter
  const meterIdor = await request(app)
    .put(`/api/meters/${mA._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ buildingId: buildingBId, householdId: householdBId });
  assert.equal(meterIdor.status, 404);

  const tA = (
    await request(app)
      .post('/api/tanks')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({
        tankCode: 'TNK-A1',
        name: 'Tank A1',
        tankType: 'UNDERGROUND',
        capacityLitres: 20000,
        currentQuantityLitres: 10000,
        minThresholdLitres: 2000,
        maxThresholdLitres: 18000,
      })
  ).body.data;

  const tankIdor = await request(app)
    .put(`/api/tanks/${tA._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ buildingId: buildingBId });
  assert.equal(tankIdor.status, 404);

  const tariffA = (
    await request(app)
      .post('/api/tariffs')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Tariff A', fixedCharge: 200, ratePerM3: 40 })
  ).body.data;

  const tariffIdor = await request(app)
    .put(`/api/tariffs/${tariffA._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ buildingId: buildingBId });
  assert.equal(tariffIdor.status, 404);

  const userIdor = await request(app)
    .post('/api/users')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({
      name: 'Cross User',
      email: 'cross@audit.test',
      password: 'Password123',
      role: ROLES.RESIDENT,
      householdId: householdBId,
    });
  assert.equal(userIdor.status, 404);
});

test('Security: File upload validation, /uploads auth, CSV formula neutralization & AuditLog immutability', async () => {
  // Unauthenticated access to /uploads must fail
  const unauthUpload = await request(app).get('/uploads/.gitkeep');
  assert.equal(unauthUpload.status, 401);

  // Disallowed file type rejected on complaint photo upload
  const badUpload = await request(app)
    .post('/api/complaints')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .field('category', 'WATER_LEAKAGE')
    .field('locationDescription', 'Lobby')
    .field('description', 'Attempt bad upload')
    .attach('photos', Buffer.from('<script>alert(1)</script>'), {
      filename: 'xss.html',
      contentType: 'text/html',
    });
  assert.equal(badUpload.status, 400);

  // CSV Formula Injection check via complaint location/household number
  const bA = await Building.findOne({ organizationId: orgA._id });
  await request(app)
    .post('/api/households')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({
      buildingId: bA._id.toString(),
      householdNumber: '=CMD|calc',
      floor: 'Floor 1',
      occupantsCount: 2,
    });

  const csvRes = await request(app)
    .get('/api/reports/export?type=household-wise&format=csv')
    .set('Authorization', `Bearer ${orgAAdminToken}`);
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /'=CMD\|calc/);

  // AuditLog immutability check
  await assert.rejects(
    async () => AuditLog.updateOne({}, { $set: { summary: 'Tampered' } }),
    /Audit logs are immutable/
  );
});

test('End-to-End 5-role workflow + exact Business Logic & Anomaly math verification', async () => {
  // Org Admin creates Water Manager, Maintenance Staff, and Resident
  await request(app)
    .post('/api/users')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ name: 'Mgr A', email: 'mgrA@audit.test', password: 'Password123', role: ROLES.WATER_MANAGER });

  const maint1 = (
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Maint 1', email: 'maint1@audit.test', password: 'Password123', role: ROLES.MAINTENANCE_STAFF })
  ).body.data;

  const maint2 = (
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Maint 2', email: 'maint2@audit.test', password: 'Password123', role: ROLES.MAINTENANCE_STAFF })
  ).body.data;

  const resUser = (
    await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({ name: 'Res A', email: 'resA@audit.test', password: 'Password123', role: ROLES.RESIDENT })
  ).body.data;

  const mgrToken = (await request(app).post('/api/auth/login').send({ email: 'mgrA@audit.test', password: 'Password123' })).body.data.accessToken;
  const maint1Token = (await request(app).post('/api/auth/login').send({ email: 'maint1@audit.test', password: 'Password123' })).body.data.accessToken;
  const maint2Token = (await request(app).post('/api/auth/login').send({ email: 'maint2@audit.test', password: 'Password123' })).body.data.accessToken;
  const resToken = (await request(app).post('/api/auth/login').send({ email: 'resA@audit.test', password: 'Password123' })).body.data.accessToken;

  const bA = await Building.findOne({ organizationId: orgA._id });
  const hh = (
    await request(app)
      .post('/api/households')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({
        buildingId: bA._id.toString(),
        householdNumber: 'A-301',
        floor: 'Floor 3',
        residentUserId: resUser._id,
        occupantsCount: 3,
      })
  ).body.data;

  const meter = (
    await request(app)
      .post('/api/meters')
      .set('Authorization', `Bearer ${orgAAdminToken}`)
      .send({
        meterCode: 'MTR-A301',
        serialNumber: 'SN-A301',
        meterType: 'HOUSEHOLD',
        buildingId: bA._id.toString(),
        householdId: hh._id,
        initialReading: 125.25,
        unit: 'M3',
      })
  ).body.data;

  // Water Manager records reading: 150.75 - 125.25 = 25.50 m³ in current month
  const now = new Date();
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const rRes = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${mgrToken}`)
    .send({
      meterId: meter._id,
      readingValue: 150.75,
      unit: 'M3',
      recordedAt: now.toISOString(),
    });
  assert.equal(rRes.status, 201);
  assert.equal(rRes.body.data.consumptionM3, 25.5);

  // Tank math: 10000 + 2500 - 4000 = 8500 L on 20000 L tank => 42.5%
  const tank = await WaterTank.findOne({ organizationId: orgA._id });
  await request(app)
    .post(`/api/tanks/${tank._id}/adjust`)
    .set('Authorization', `Bearer ${mgrToken}`)
    .send({ changeType: 'INFLOW', quantityLitres: 2500 });
  const outRes = await request(app)
    .post(`/api/tanks/${tank._id}/adjust`)
    .set('Authorization', `Bearer ${mgrToken}`)
    .send({ changeType: 'OUTFLOW', quantityLitres: 4000 });
  assert.equal(outRes.body.data.tank.currentQuantityLitres, 8500);
  assert.equal(outRes.body.data.tank.utilizationPercent, 42.5);

  // Resident submits complaint -> Org Admin assigns Maint 1 -> Maint 2 blocked (403) -> Maint 1 cannot close (403) -> Maint 1 resolves
  const cmp = (
    await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${resToken}`)
      .field('category', 'PIPE_DAMAGE')
      .field('locationDescription', 'A-301 Bathroom')
      .field('description', 'Pipe joint leaking')
  ).body.data;

  await request(app)
    .put(`/api/complaints/${cmp._id}`)
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ assignedStaffId: maint1._id });

  const maint2Forbidden = await request(app)
    .put(`/api/complaints/${cmp._id}`)
    .set('Authorization', `Bearer ${maint2Token}`)
    .send({ status: 'IN_PROGRESS' });
  assert.equal(maint2Forbidden.status, 403);

  const maint1CloseBlocked = await request(app)
    .put(`/api/complaints/${cmp._id}`)
    .set('Authorization', `Bearer ${maint1Token}`)
    .send({ status: 'CLOSED' });
  assert.equal(maint1CloseBlocked.status, 403);

  const maint1Resolve = await request(app)
    .put(`/api/complaints/${cmp._id}`)
    .set('Authorization', `Bearer ${maint1Token}`)
    .send({ status: 'RESOLVED', resolutionNotes: 'Joint replaced' });
  assert.equal(maint1Resolve.status, 200);
  assert.equal(maint1Resolve.body.data.status, 'RESOLVED');

  // Billing math: Fixed 200 + (25.5 * 40 = 1020) + Other 50 - Adj 70 = 1200
  const billRes = await request(app)
    .post('/api/bills/generate')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({
      billingPeriod: period,
      householdId: hh._id,
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
      otherCharges: 50,
      adjustments: 70,
    });
  assert.equal(billRes.status, 201);
  assert.equal(billRes.body.data.totalAmount, 1200);

  // Partial payment 500 + Final payment 700
  await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ billId: billRes.body.data._id, amount: 500, paymentMethod: 'UPI' });
  const payFinal = await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ billId: billRes.body.data._id, amount: 700, paymentMethod: 'CASH' });
  assert.equal(payFinal.body.data.bill.amountPaid, 1200);
  assert.equal(payFinal.body.data.bill.paymentStatus, 'PAID');

  const persistedBill = await WaterBill.findById(billRes.body.data._id);
  const persistedTxns = await PaymentTransaction.find({ billId: persistedBill._id });
  assert.equal(persistedBill.paymentStatus, 'PAID');
  assert.equal(persistedTxns.length, 2);

  // Simulated anomaly alert isolation: tick creates SIMULATED alerts, clear deletes only SIMULATED
  await request(app)
    .put('/api/simulation')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ enabled: true, paused: true });

  // Create 3 baseline readings on MTR-A1 so forceAbnormal triggers SUDDEN_CONSUMPTION_INCREASE
  const mA1 = await WaterMeter.findOne({ organizationId: orgA._id, meterCode: 'MTR-A1' });
  for (let i = 1; i <= 3; i += 1) {
    await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        meterId: mA1._id.toString(),
        readingValue: i,
        unit: 'M3',
        recordedAt: new Date(Date.now() - (5 - i) * 86400000).toISOString(),
      });
  }
  await request(app)
    .post('/api/simulation/tick')
    .set('Authorization', `Bearer ${orgAAdminToken}`)
    .send({ forceAbnormal: true });

  const simAlertsBefore = await LeakageAlert.countDocuments({
    organizationId: orgA._id,
    source: 'SIMULATED',
  });
  assert.ok(simAlertsBefore >= 1);

  await request(app)
    .delete('/api/simulation/records')
    .set('Authorization', `Bearer ${orgAAdminToken}`);

  const simAlertsAfter = await LeakageAlert.countDocuments({
    organizationId: orgA._id,
    source: 'SIMULATED',
  });
  assert.equal(simAlertsAfter, 0);
});

test('Security: Brute-force rate limiter triggers 429 after 20 rapid login attempts', async () => {
  // Fresh app instance so memory store starts at 0
  const freshApp = createApp();
  let lastStatus = 200;
  for (let i = 0; i < 22; i += 1) {
    const res = await request(freshApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@audit.test', password: 'WrongPassword1' });
    lastStatus = res.status;
  }
  assert.equal(lastStatus, 429);
});
