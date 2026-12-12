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
import { WaterMeter } from '../models/WaterMeter.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase5';
let app;
let adminToken;
let staffToken;
let residentToken;
let staffId;
let householdId;
let meterId;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const org = await Organization.create({
    name: 'Phase 5 Support Org',
    code: 'P5S',
    type: 'APARTMENT',
    address: '55 Billing Way',
    city: 'Pune',
    state: 'MH',
    postalCode: '411001',
    contactEmail: 'p5@test.com',
    contactNumber: '9666666666',
  });

  await User.create({
    name: 'Admin P5',
    email: 'admin@p5.test',
    passwordHash: 'Password123',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
  });

  const staff = await User.create({
    name: 'Maint Staff P5',
    email: 'staff@p5.test',
    passwordHash: 'Password123',
    role: ROLES.MAINTENANCE_STAFF,
    organizationId: org._id,
  });
  staffId = staff._id.toString();

  const resident = await User.create({
    name: 'Resident P5',
    email: 'res@p5.test',
    passwordHash: 'Password123',
    role: ROLES.RESIDENT,
    organizationId: org._id,
  });

  const b = await Building.create({
    organizationId: org._id,
    name: 'Cedar Block',
    code: 'CDR',
    totalFloors: 4,
  });

  const hh = await Household.create({
    organizationId: org._id,
    buildingId: b._id,
    householdNumber: 'C-201',
    floor: 'Floor 2',
    residentUserId: resident._id,
    occupantsCount: 4,
  });
  householdId = hh._id.toString();
  resident.householdId = hh._id;
  await resident.save();

  const meter = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MTR-C201',
    serialNumber: 'SN-C201',
    meterType: 'HOUSEHOLD',
    buildingId: b._id,
    householdId: hh._id,
    initialReadingM3: 10,
    currentReadingM3: 10,
  });
  meterId = meter._id.toString();

  adminToken = (await request(app).post('/api/auth/login').send({ email: 'admin@p5.test', password: 'Password123' })).body.data.accessToken;
  staffToken = (await request(app).post('/api/auth/login').send({ email: 'staff@p5.test', password: 'Password123' })).body.data.accessToken;
  residentToken = (await request(app).post('/api/auth/login').send({ email: 'res@p5.test', password: 'Password123' })).body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Complaint lifecycle: submit, assign staff, complete task & resolve complaint', async () => {
  const cRes = await request(app)
    .post('/api/complaints')
    .set('Authorization', `Bearer ${residentToken}`)
    .field('category', 'WATER_LEAKAGE')
    .field('priority', 'HIGH')
    .field('locationDescription', 'C-201 Kitchen Sink Valve')
    .field('description', 'Continuous dripping under sink');
  assert.equal(cRes.status, 201);
  const complaintId = cRes.body.data._id;

  const assignRes = await request(app)
    .put(`/api/complaints/${complaintId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ assignedStaffId: staffId });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.data.status, 'ASSIGNED');

  const tasksRes = await request(app)
    .get('/api/maintenance/tasks')
    .set('Authorization', `Bearer ${staffToken}`);
  assert.equal(tasksRes.status, 200);
  assert.equal(tasksRes.body.data.length, 1);
  const taskId = tasksRes.body.data[0]._id;

  const completeRes = await request(app)
    .put(`/api/maintenance/tasks/${taskId}`)
    .set('Authorization', `Bearer ${staffToken}`)
    .field('status', 'COMPLETED')
    .field('inspectionNotes', 'Worn washer')
    .field('repairDetails', 'Replaced valve washer')
    .field('completionReport', 'Leak stopped');
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.body.data.status, 'COMPLETED');
  assert.equal(completeRes.body.data.complaintId.status, 'RESOLVED');
});

test('Billing calculation, duplicate prevention, and partial/full payment recording work', async () => {
  // Record 15 m³ consumption in 2026-12
  await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterId,
      readingValue: 25,
      unit: 'M3',
      recordedAt: '2026-12-05T10:00:00.000Z',
    });

  // Configure tariff: Fixed 100 + 20/m³
  const tRes = await request(app)
    .post('/api/tariffs')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Standard Tariff', fixedCharge: 100, ratePerM3: 20, connectionType: 'ALL' });
  assert.equal(tRes.status, 201);

  // Generate bill for 2026-12: 100 + (15 * 20) = 400
  const bRes = await request(app)
    .post('/api/bills/generate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ billingPeriod: '2026-12', householdId, dueDate: '2026-12-30' });
  assert.equal(bRes.status, 201);
  assert.equal(bRes.body.data.totalConsumptionM3, 15);
  assert.equal(bRes.body.data.totalAmount, 400);
  const billId = bRes.body.data._id;

  // Duplicate bill generation for same household & period must be rejected (409)
  const dupBill = await request(app)
    .post('/api/bills/generate')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ billingPeriod: '2026-12', householdId, dueDate: '2026-12-30' });
  assert.equal(dupBill.status, 409);

  // Partial payment 150
  const pay1 = await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ billId, amount: 150, paymentMethod: 'UPI', referenceNumber: 'UPI-111' });
  assert.equal(pay1.status, 201);
  assert.equal(pay1.body.data.bill.paymentStatus, 'PARTIALLY_PAID');

  // Overpayment (>250 remaining) must fail
  const overPay = await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ billId, amount: 300, paymentMethod: 'CASH' });
  assert.equal(overPay.status, 400);

  // Remaining 250 -> PAID
  const pay2 = await request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ billId, amount: 250, paymentMethod: 'CASH', referenceNumber: 'REC-222' });
  assert.equal(pay2.status, 201);
  assert.equal(pay2.body.data.bill.paymentStatus, 'PAID');
});
