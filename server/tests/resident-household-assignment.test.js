import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTariff } from '../models/WaterTariff.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_resident_assignment';
let app;
let org;
let orgOther;
let adminToken;
let buildingId;
let household1Id; // Has meter + readings + bill
let household2Id; // Has meter + readings, NO bill
let householdOtherOrgId;
let meter1Id;
let meter2Id;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  org = await Organization.create({
    name: 'Resident Test Org',
    code: 'RTO',
    type: 'GATED_COMMUNITY',
    address: '10 Resident Blvd',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560001',
    contactEmail: 'rto@test.com',
    contactNumber: '9000000010',
  });

  orgOther = await Organization.create({
    name: 'Other Org',
    code: 'OTH',
    type: 'APARTMENT',
    address: '99 Other Blvd',
    city: 'Pune',
    state: 'MH',
    postalCode: '411001',
    contactEmail: 'oth@test.com',
    contactNumber: '9000000011',
  });

  await User.create({
    name: 'RTO Admin',
    email: 'admin@rto.test',
    passwordHash: 'Password123',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
  });

  adminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@rto.test', password: 'Password123' })
  ).body.data.accessToken;

  const b = await Building.create({
    organizationId: org._id,
    name: 'Pine Block',
    code: 'PINE',
    totalFloors: 4,
  });
  buildingId = b._id.toString();

  const bOther = await Building.create({
    organizationId: orgOther._id,
    name: 'Other Block',
    code: 'OTHB',
    totalFloors: 2,
  });

  const h1 = await Household.create({
    organizationId: org._id,
    buildingId: b._id,
    householdNumber: 'P-101',
    floor: 'Floor 1',
    occupantsCount: 4,
  });
  household1Id = h1._id.toString();

  const h2 = await Household.create({
    organizationId: org._id,
    buildingId: b._id,
    householdNumber: 'P-202',
    floor: 'Floor 2',
    occupantsCount: 2,
  });
  household2Id = h2._id.toString();

  const hOther = await Household.create({
    organizationId: orgOther._id,
    buildingId: bOther._id,
    householdNumber: 'O-101',
    floor: 'Floor 1',
    occupantsCount: 3,
  });
  householdOtherOrgId = hOther._id.toString();

  const m1 = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MTR-P101',
    serialNumber: 'SN-P101',
    meterType: 'HOUSEHOLD',
    buildingId: b._id,
    householdId: h1._id,
    initialReadingM3: 100,
    currentReadingM3: 100,
  });
  meter1Id = m1._id.toString();

  const m2 = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MTR-P202',
    serialNumber: 'SN-P202',
    meterType: 'HOUSEHOLD',
    buildingId: b._id,
    householdId: h2._id,
    initialReadingM3: 50,
    currentReadingM3: 50,
  });
  meter2Id = m2._id.toString();

  const now = new Date();
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15, 10, 0, 0));
  const curMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(now.getUTCDate(), 20), 10, 0, 0));

  // Household 1: prev month = 8 m³ (100 -> 108), current month = 12 m³ (108 -> 120)
  await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId: meter1Id, readingValue: 108, unit: 'M3', recordedAt: prevMonthDate.toISOString() });
  await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId: meter1Id, readingValue: 120, unit: 'M3', recordedAt: curMonthDate.toISOString() });

  // Household 2: current month = 5.5 m³ (50 -> 55.5), NO bill generated
  await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId: meter2Id, readingValue: 55.5, unit: 'M3', recordedAt: curMonthDate.toISOString() });

  // Tariff & Bill for Household 1 ONLY
  await WaterTariff.create({
    organizationId: org._id,
    name: 'RTO Standard',
    fixedCharge: 100,
    ratePerM3: 30,
    connectionType: 'ALL',
  });
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  await request(app)
    .post('/api/bills/generate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      billingPeriod: period,
      householdId: household1Id,
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
    });
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Scenarios 1-8: Unassigned onboarding -> Assignment -> Dashboard DB integration -> Isolation -> Reassignment', async () => {
  // 1. Newly registered unassigned resident
  const regRes = await request(app).post('/api/auth/register').send({
    name: 'Neha Verma',
    email: 'neha@rto.test',
    password: 'Password123',
    phone: '9988776655',
    organizationCode: 'RTO',
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.data.user.assignmentStatus, 'UNASSIGNED');
  assert.equal(regRes.body.data.user.householdId, null);
  const nehaToken = regRes.body.data.accessToken;
  const nehaId = regRes.body.data.user._id;

  const unassignedDash = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${nehaToken}`);
  assert.equal(unassignedDash.status, 200);
  assert.equal(unassignedDash.body.data.assignmentStatus, 'UNASSIGNED');
  assert.equal(unassignedDash.body.data.household, null);
  assert.equal(unassignedDash.body.data.latestBill, null);

  // Resident submits household assignment request -> status becomes PENDING_APPROVAL
  const reqCreate = await request(app)
    .post('/api/households/assignment-requests')
    .set('Authorization', `Bearer ${nehaToken}`)
    .send({
      buildingId,
      requestedFloor: 'Floor 1',
      requestedHouseholdNumber: 'P-101',
      occupantsCount: 4,
      notes: 'Moved into P-101',
    });
  assert.equal(reqCreate.status, 201);
  const requestId = reqCreate.body.data._id;

  const pendingDash = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${nehaToken}`);
  assert.equal(pendingDash.body.data.assignmentStatus, 'PENDING_APPROVAL');
  assert.equal(pendingDash.body.data.pendingAssignmentRequest.requestedHouseholdNumber, 'P-101');

  // 7 (partial): Unauthorized resident cannot self-assign or assign cross-org
  const unauthAssign = await request(app)
    .post(`/api/households/${household1Id}/assign-resident`)
    .set('Authorization', `Bearer ${nehaToken}`)
    .send({ residentUserId: nehaId });
  assert.equal(unauthAssign.status, 403);

  const crossOrgAssign = await request(app)
    .post(`/api/households/${householdOtherOrgId}/assign-resident`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ residentUserId: nehaId });
  assert.equal(crossOrgAssign.status, 404);

  // 2. Admin reviews & approves request -> assigns Neha to P-101
  const reviewRes = await request(app)
    .put(`/api/households/assignment-requests/${requestId}/review`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'APPROVED', householdId: household1Id });
  assert.equal(reviewRes.status, 200);
  assert.equal(reviewRes.body.data.residentUserId._id, nehaId);

  // Duplicate assignment to P-202 without allowReassign is blocked (409)
  const dupAssign = await request(app)
    .post(`/api/households/${household2Id}/assign-resident`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ residentUserId: nehaId, allowReassign: false });
  assert.equal(dupAssign.status, 409);

  // 3, 4, 5. Assigned resident dashboard shows exact household, linked meter, readings, usage, and bill
  const dash1 = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${nehaToken}`);
  assert.equal(dash1.status, 200);
  const d1 = dash1.body.data;
  assert.equal(d1.assignmentStatus, 'ASSIGNED');
  assert.equal(d1.household.householdNumber, 'P-101');
  assert.equal(d1.household.buildingId.name, 'Pine Block');
  assert.equal(d1.household.floor, 'Floor 1');
  assert.equal(d1.household.occupantsCount, 4);
  assert.equal(d1.meter.meterCode, 'MTR-P101');
  assert.equal(d1.meter.currentReadingM3, 120);
  assert.equal(d1.stats.currentMonthUsageM3, 12);
  assert.equal(d1.stats.previousMonthUsageM3, 8);
  assert.equal(d1.recentReadings.length, 2);
  // Bill: 100 + (12 * 30) = 460
  assert.equal(d1.latestBill.totalAmount, 460);
  assert.equal(d1.latestBill.paymentStatus, 'UNPAID');

  // 7. Resident cannot access P-202 meter or readings
  const forbiddenMeter = await request(app)
    .get(`/api/meters/${meter2Id}`)
    .set('Authorization', `Bearer ${nehaToken}`);
  assert.equal(forbiddenMeter.status, 403);

  const myBills = await request(app)
    .get('/api/bills')
    .set('Authorization', `Bearer ${nehaToken}`);
  assert.equal(myBills.status, 200);
  assert.equal(myBills.body.data.length, 1);
  assert.equal(myBills.body.data[0].householdId._id, household1Id);

  // 6 & 8. Reassign Neha to P-202 (which has readings 5.5 m³ and NO bill)
  const reassignRes = await request(app)
    .post(`/api/households/${household2Id}/assign-resident`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ residentUserId: nehaId, allowReassign: true, reason: 'Shifted to P-202' });
  assert.equal(reassignRes.status, 200);

  // Verify old household P-101 is now unassigned and preserved assignment history
  const hist1 = await request(app)
    .get(`/api/households/${household1Id}/assignment-history`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(hist1.status, 200);
  assert.equal(hist1.body.data.currentResident, null);
  assert.equal(hist1.body.data.history.length, 2); // ASSIGNED + REASSIGNED_OUT

  // Verify dashboard immediately reflects P-202: 5.5 m³ usage, MTR-P202, and NO bill
  const dash2 = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${nehaToken}`);
  const d2 = dash2.body.data;
  assert.equal(d2.household.householdNumber, 'P-202');
  assert.equal(d2.household.occupantsCount, 2);
  assert.equal(d2.meter.meterCode, 'MTR-P202');
  assert.equal(d2.stats.currentMonthUsageM3, 5.5);
  assert.equal(d2.stats.previousMonthUsageM3, 0);
  assert.equal(d2.latestBill, null);
  assert.equal(d2.stats.latestBillAmount, 0);

  // Admin can also search households by building, floor, and unit number
  const searchBuilding = await request(app)
    .get('/api/households?search=Pine&assignmentStatus=UNASSIGNED')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(searchBuilding.status, 200);
  assert.equal(searchBuilding.body.data.length, 1);
  assert.equal(searchBuilding.body.data[0].householdNumber, 'P-101');
});
