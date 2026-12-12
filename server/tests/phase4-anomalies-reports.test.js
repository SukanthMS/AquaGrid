import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { WaterMeter } from '../models/WaterMeter.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase4';
let app;
let adminToken;
let buildingId;
let mainMeterId;
let subMeterId;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const org = await Organization.create({
    name: 'Phase 4 Anomaly Org',
    code: 'P4A',
    type: 'APARTMENT',
    address: '42 Sensor Ave',
    city: 'Bengaluru',
    state: 'KA',
    postalCode: '560001',
    contactEmail: 'p4@test.com',
    contactNumber: '9777777777',
  });

  await User.create({
    name: 'Admin P4',
    email: 'admin@p4.test',
    passwordHash: 'Password123',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
  });

  const building = await Building.create({
    organizationId: org._id,
    name: 'Tower B',
    code: 'TWR-B',
    totalFloors: 3,
  });
  buildingId = building._id.toString();

  const hh = await Household.create({
    organizationId: org._id,
    buildingId: building._id,
    householdNumber: 'B-101',
    floor: 'Floor 1',
    occupantsCount: 3,
  });

  const mainMeter = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MAIN-B',
    serialNumber: 'SN-MB1',
    meterType: 'MAIN_BUILDING',
    buildingId: building._id,
    initialReadingM3: 0,
    currentReadingM3: 0,
  });
  mainMeterId = mainMeter._id.toString();

  const subMeter = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'SUB-B101',
    serialNumber: 'SN-SB101',
    meterType: 'HOUSEHOLD',
    buildingId: building._id,
    householdId: hh._id,
    initialReadingM3: 0,
    currentReadingM3: 0,
  });
  subMeterId = subMeter._id.toString();

  adminToken = (
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@p4.test', password: 'Password123' })
  ).body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Sudden spike anomaly and building imbalance alerts are generated and exportable', async () => {
  const now = Date.now();
  // Establish baseline of ~1 m³ per day for 4 days
  for (let d = 5; d >= 2; d -= 1) {
    const val = 6 - d; // 1, 2, 3, 4
    await request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        meterId: subMeterId,
        readingValue: val,
        unit: 'M3',
        recordedAt: new Date(now - d * 24 * 60 * 60 * 1000).toISOString(),
      });
  }

  // Sudden spike: +10 m³ (10x baseline of 1 m³)
  const spikeRes = await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterId: subMeterId,
      readingValue: 14,
      unit: 'M3',
      recordedAt: new Date(now - 6 * 60 * 60 * 1000).toISOString(),
    });
  assert.equal(spikeRes.status, 201);
  assert.equal(spikeRes.body.data.isFlaggedHigh, true);

  const spikeAlert = await LeakageAlert.findOne({
    meterId: subMeterId,
    category: 'SUDDEN_CONSUMPTION_INCREASE',
  });
  assert.ok(spikeAlert);

  // Building main meter shows 30 m³ while sub-meter totaled 14 m³ (>15% imbalance)
  await request(app)
    .post('/api/readings')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      meterId: mainMeterId,
      readingValue: 30,
      unit: 'M3',
      recordedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
    });

  const scanRes = await request(app)
    .post('/api/alerts/run-scan')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ days: 7 });
  assert.equal(scanRes.status, 200);
  assert.ok(
    scanRes.body.data.generatedAlerts.some((a) => a.category === 'BUILDING_WATER_IMBALANCE')
  );

  // Analytics & CSV/PDF report exports
  const analyticsRes = await request(app)
    .get('/api/analytics/overview')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(analyticsRes.status, 200);
  assert.ok(analyticsRes.body.data.metrics.activeLeakageAlerts >= 2);

  const csvRes = await request(app)
    .get('/api/reports/export?type=leakage-alerts&format=csv')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /SUDDEN_CONSUMPTION_INCREASE/);
});
