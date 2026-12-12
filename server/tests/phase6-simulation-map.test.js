import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { WaterMeter } from '../models/WaterMeter.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase6';
let app;
let adminToken;
let meterId;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const org = await Organization.create({
    name: 'Phase 6 Sim Org',
    code: 'P6S',
    type: 'COMMERCIAL_BUILDING',
    address: '99 Sim Plaza',
    city: 'Chennai',
    state: 'TN',
    postalCode: '600001',
    contactEmail: 'p6@test.com',
    contactNumber: '9555555555',
  });

  await User.create({
    name: 'Admin P6',
    email: 'admin@p6.test',
    passwordHash: 'Password123',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
  });

  const bMapped = await Building.create({
    organizationId: org._id,
    name: 'Mapped Building',
    code: 'MAP-1',
    totalFloors: 3,
    location: { lat: 13.0827, lng: 80.2707 },
  });

  await Building.create({
    organizationId: org._id,
    name: 'Unmapped Building',
    code: 'UNMAP-1',
    totalFloors: 2,
  });

  const meter = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MTR-SIM1',
    serialNumber: 'SN-SIM1',
    meterType: 'MAIN_BUILDING',
    buildingId: bMapped._id,
    initialReadingM3: 10,
    currentReadingM3: 10,
  });
  meterId = meter._id.toString();

  adminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@p6.test', password: 'Password123' })
  ).body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Simulation is disabled by default, tags SIMULATED source, and preserves manual readings on clear', async () => {
  const statusRes = await request(app)
    .get('/api/simulation')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.data.config.enabled, false);

  // Tick rejected while disabled
  const blockedTick = await request(app)
    .post('/api/simulation/tick')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(blockedTick.status, 400);

  // Record a real MANUAL reading
  const manualRes = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ meterId, readingValue: 15, unit: 'M3' });
  assert.equal(manualRes.status, 201);
  assert.equal(manualRes.body.data.source, 'MANUAL');

  // Enable simulation (paused so background interval doesn't race in test) & trigger manual tick
  await request(app)
    .put('/api/simulation')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ enabled: true, paused: true, intervalSeconds: 60 });

  const tickRes = await request(app)
    .post('/api/simulation/tick')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ forceAbnormal: false });
  assert.equal(tickRes.status, 200);
  assert.equal(tickRes.body.data.meterReadingsCreated, 1);

  const simReadings = await MeterReading.find({ meterId, source: 'SIMULATED' });
  assert.equal(simReadings.length, 1);

  // Clear simulated records -> manual reading remains untouched
  const clearRes = await request(app)
    .delete('/api/simulation/records')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.body.data.deletedMeterReadings, 1);

  const remainingManual = await MeterReading.find({ meterId, source: 'MANUAL' });
  assert.equal(remainingManual.length, 1);
  assert.equal(remainingManual[0].readingValueM3, 15);
});

test('Map locations API only returns saved coordinates and flags unmapped buildings', async () => {
  const mapRes = await request(app)
    .get('/api/maps/locations')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(mapRes.status, 200);
  assert.equal(mapRes.body.data.markers.length, 1);
  assert.equal(mapRes.body.data.markers[0].title, 'Mapped Building (MAP-1)');
  assert.equal(mapRes.body.data.unmapped.length, 1);
  assert.equal(mapRes.body.data.unmapped[0].name, 'Unmapped Building (UNMAP-1)');
});
