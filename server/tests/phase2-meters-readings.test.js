import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase2';
let app;
let adminToken;
let resident1Token;
let resident2Token;
let buildingId;
let household1Id;
let household2Id;
let meter1Id;
let meter2Id;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const org = await Organization.create({
    name: 'Phase 2 Community',
    code: 'P2C',
    type: 'APARTMENT',
    address: '100 Water Rd',
    city: 'Chennai',
    state: 'TN',
    postalCode: '600001',
    contactEmail: 'p2@test.com',
    contactNumber: '9876543210',
  });

  await User.create({
    name: 'Org Admin',
    email: 'admin@p2.test',
    passwordHash: 'Password123',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
  });

  const r1 = await User.create({
    name: 'Resident One',
    email: 'res1@p2.test',
    passwordHash: 'Password123',
    role: ROLES.RESIDENT,
    organizationId: org._id,
  });

  const r2 = await User.create({
    name: 'Resident Two',
    email: 'res2@p2.test',
    passwordHash: 'Password123',
    role: ROLES.RESIDENT,
    organizationId: org._id,
  });

  const aLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@p2.test', password: 'Password123' });
  adminToken = aLogin.body.data.accessToken;

  const r1Login = await request(app)
    .post('/api/auth/login')
    .send({ email: r1.email, password: 'Password123' });
  resident1Token = r1Login.body.data.accessToken;

  const r2Login = await request(app)
    .post('/api/auth/login')
    .send({ email: r2.email, password: 'Password123' });
  resident2Token = r2Login.body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Buildings, households, and meters can be created and linked', async () => {
  const bRes = await request(app)
    .post('/api/buildings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ name: 'Tower A', code: 'TWR-A', totalFloors: 5 });
  assert.equal(bRes.status, 201);
  buildingId = bRes.body.data._id;

  const r1 = await User.findOne({ email: 'res1@p2.test' });
  const r2 = await User.findOne({ email: 'res2@p2.test' });

  const h1Res = await request(app)
    .post('/api/households')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      buildingId,
      householdNumber: 'A-101',
      floor: 'Floor 1',
      residentUserId: r1._id.toString(),
      occupantsCount: 3,
    });
  assert.equal(h1Res.status, 201);
  household1Id = h1Res.body.data._id;

  const h2Res = await request(app)
    .post('/api/households')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      buildingId,
      householdNumber: 'A-102',
      floor: 'Floor 1',
      residentUserId: r2._id.toString(),
      occupantsCount: 2,
    });
  assert.equal(h2Res.status, 201);
  household2Id = h2Res.body.data._id;

  const m1Res = await request(app)
    .post('/api/meters')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterCode: 'MTR-A101',
      serialNumber: 'SN-101',
      meterType: 'HOUSEHOLD',
      buildingId,
      householdId: household1Id,
      initialReading: 100,
      unit: 'M3',
    });
  assert.equal(m1Res.status, 201);
  meter1Id = m1Res.body.data._id;

  const m2Res = await request(app)
    .post('/api/meters')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterCode: 'MTR-A102',
      serialNumber: 'SN-102',
      meterType: 'HOUSEHOLD',
      buildingId,
      householdId: household2Id,
      initialReading: 50000,
      unit: 'LITRES',
    });
  assert.equal(m2Res.status, 201);
  assert.equal(m2Res.body.data.initialReadingM3, 50);
  meter2Id = m2Res.body.data._id;
});

test('Meter reading validation calculates consumption, rejects lower readings & duplicates', async () => {
  const t1 = '2026-12-01T10:00:00.000Z';
  const r1 = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId: meter1Id, readingValue: 112.5, unit: 'M3', recordedAt: t1 });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.data.consumptionM3, 12.5);
  assert.equal(r1.body.data.source, 'MANUAL');

  // Duplicate timestamp rejected
  const dup = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId: meter1Id, readingValue: 115, unit: 'M3', recordedAt: t1 });
  assert.equal(dup.status, 409);

  // Lower reading rejected without correction flag
  const lower = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterId: meter1Id,
      readingValue: 110,
      unit: 'M3',
      recordedAt: '2026-12-02T10:00:00.000Z',
    });
  assert.equal(lower.status, 400);

  // Litres conversion on meter 2 (initial 50 m³ -> 54,000 L = 54 m³ => consumption 4 m³)
  const r2 = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterId: meter2Id,
      readingValue: 54000,
      unit: 'LITRES',
      recordedAt: '2026-12-02T10:00:00.000Z',
    });
  assert.equal(r2.status, 201);
  assert.equal(r2.body.data.readingValueM3, 54);
  assert.equal(r2.body.data.consumptionM3, 4);
});

test('CSV import creates CSV_IMPORT readings and Residents cannot tamper or view other units', async () => {
  const csv = [
    'meterCode,readingValue,unit,recordedAt,notes',
    'MTR-A101,120,M3,2026-12-03T10:00:00.000Z,CSV batch',
  ].join('\n');

  const csvRes = await request(app)
    .post('/api/readings/import-csv')
    .set('Authorization', `Bearer ${adminToken}`)
    .attach('file', Buffer.from(csv), 'readings.csv');
  assert.equal(csvRes.status, 201);
  assert.equal(csvRes.body.data.imported, 1);

  // Resident 1 cannot submit reading
  const resSubmit = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${resident1Token}`)
    .send({ meterId: meter1Id, readingValue: 999, unit: 'M3' });
  assert.equal(resSubmit.status, 403);

  // Resident 1 only sees own household readings
  const r1List = await request(app)
    .get('/api/readings')
    .set('Authorization', `Bearer ${resident1Token}`);
  assert.equal(r1List.status, 200);
  assert.ok(r1List.body.data.every((r) => r.householdId._id === household1Id));
  assert.ok(r1List.body.data.some((r) => r.source === 'CSV_IMPORT'));

  // Resident 2 cannot view Resident 1 meter details
  const r2Forbidden = await request(app)
    .get(`/api/meters/${meter1Id}`)
    .set('Authorization', `Bearer ${resident2Token}`);
  assert.equal(r2Forbidden.status, 403);
});
