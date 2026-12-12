import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/aquagrid_test_phase3';
let app;
let adminToken;
let managerToken;
let residentToken;
let buildingId;
let tankId;

before(async () => {
  await connectDB(TEST_URI);
  await mongoose.connection.db.dropDatabase();
  app = createApp();

  const org = await Organization.create({
    name: 'Phase 3 Ops Org',
    code: 'P3O',
    type: 'GATED_COMMUNITY',
    address: '1 Reservoir Lane',
    city: 'Hyderabad',
    state: 'TS',
    postalCode: '500001',
    contactEmail: 'p3@test.com',
    contactNumber: '9888888888',
  });

  await User.create([
    { name: 'Admin', email: 'admin@p3.test', passwordHash: 'Password123', role: ROLES.ORG_ADMIN, organizationId: org._id },
    { name: 'Water Mgr', email: 'mgr@p3.test', passwordHash: 'Password123', role: ROLES.WATER_MANAGER, organizationId: org._id },
    { name: 'Resident', email: 'res@p3.test', passwordHash: 'Password123', role: ROLES.RESIDENT, organizationId: org._id },
  ]);

  const b = await Building.create({
    organizationId: org._id,
    name: 'Block A',
    code: 'BLK-A',
    totalFloors: 4,
  });
  buildingId = b._id.toString();

  adminToken = (await request(app).post('/api/auth/login').send({ email: 'admin@p3.test', password: 'Password123' })).body.data.accessToken;
  managerToken = (await request(app).post('/api/auth/login').send({ email: 'mgr@p3.test', password: 'Password123' })).body.data.accessToken;
  residentToken = (await request(app).post('/api/auth/login').send({ email: 'res@p3.test', password: 'Password123' })).body.data.accessToken;
});

after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('Tank capacity, atomic inflow/outflow, and low-water alert trigger work', async () => {
  const createRes = await request(app)
    .post('/api/tanks')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      tankCode: 'TNK-MAIN',
      name: 'Main Sump',
      buildingId,
      tankType: 'UNDERGROUND',
      capacityLitres: 10000,
      currentQuantityLitres: 5000,
      minThresholdLitres: 2000,
      maxThresholdLitres: 9000,
    });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.utilizationPercent, 50);
  tankId = createRes.body.data._id;

  // Reject inflow exceeding capacity
  const overInflow = await request(app)
    .post(`/api/tanks/${tankId}/adjust`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ changeType: 'INFLOW', quantityLitres: 6000 });
  assert.equal(overInflow.status, 400);

  // Reject outflow exceeding current quantity
  const overOutflow = await request(app)
    .post(`/api/tanks/${tankId}/adjust`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ changeType: 'OUTFLOW', quantityLitres: 6000 });
  assert.equal(overOutflow.status, 400);

  // Outflow of 3500 L leaves 1500 L (below 2000 L minThreshold) -> generates LOW_TANK_LEVEL alert
  const validOutflow = await request(app)
    .post(`/api/tanks/${tankId}/adjust`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ changeType: 'OUTFLOW', quantityLitres: 3500, notes: 'Morning supply' });
  assert.equal(validOutflow.status, 200);
  assert.equal(validOutflow.body.data.tank.currentQuantityLitres, 1500);

  const lowAlert = await LeakageAlert.findOne({ tankId, category: 'LOW_TANK_LEVEL' });
  assert.ok(lowAlert);

  // Refill back to 8000 L
  const refill = await request(app)
    .post(`/api/tanks/${tankId}/adjust`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ changeType: 'INFLOW', quantityLitres: 6500 });
  assert.equal(refill.status, 200);
  assert.equal(refill.body.data.tank.currentQuantityLitres, 8000);
});

test('Water distribution prevents over-allocation and deducts tank on completion', async () => {
  // Cannot allocate 9000 L when tank has 8000 L
  const overAlloc = await request(app)
    .post('/api/distributions')
    .set('Authorization', `Bearer ${managerToken}`)
    .send({
      sourceTankId: tankId,
      destinationBuildingId: buildingId,
      allocatedLitres: 9000,
      distributionDate: '2026-12-10T10:00:00.000Z',
    });
  assert.equal(overAlloc.status, 400);

  // Allocate 5000 L
  const d1 = await request(app)
    .post('/api/distributions')
    .set('Authorization', `Bearer ${managerToken}`)
    .send({
      sourceTankId: tankId,
      destinationBuildingId: buildingId,
      allocatedLitres: 5000,
      distributionDate: '2026-12-10T10:00:00.000Z',
    });
  assert.equal(d1.status, 201);
  const distId = d1.body.data._id;

  // Second allocation of 4000 L exceeds remaining 3000 L unreserved water
  const d2 = await request(app)
    .post('/api/distributions')
    .set('Authorization', `Bearer ${managerToken}`)
    .send({
      sourceTankId: tankId,
      destinationBuildingId: buildingId,
      allocatedLitres: 4000,
      distributionDate: '2026-12-10T12:00:00.000Z',
    });
  assert.equal(d2.status, 400);

  // Transition PLANNED -> APPROVED -> IN_PROGRESS -> COMPLETED (with 4500 L distributed)
  await request(app)
    .put(`/api/distributions/${distId}/status`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ status: 'APPROVED' });

  await request(app)
    .put(`/api/distributions/${distId}/status`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ status: 'IN_PROGRESS' });

  const completeRes = await request(app)
    .put(`/api/distributions/${distId}/status`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ status: 'COMPLETED', distributedLitres: 4500 });
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.body.data.status, 'COMPLETED');
  assert.equal(completeRes.body.data.sourceTankId.currentQuantityLitres, 3500);
});

test('Tanker request & rejection validation and shortage unavailability work', async () => {
  const tReq = await request(app)
    .post('/api/tankers')
    .set('Authorization', `Bearer ${residentToken}`)
    .send({
      requiredLitres: 5000,
      reason: 'Low pressure in Block A',
      requestedDate: '2026-12-11',
      deliveryAddress: 'Block A Gate',
    });
  assert.equal(tReq.status, 201);
  const tankerId = tReq.body.data._id;

  // Rejecting without reason fails
  const badReject = await request(app)
    .put(`/api/tankers/${tankerId}`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ status: 'REJECTED' });
  assert.equal(badReject.status, 400);

  const goodApprove = await request(app)
    .put(`/api/tankers/${tankerId}`)
    .set('Authorization', `Bearer ${managerToken}`)
    .send({ status: 'APPROVED', tankerDetails: { vendorName: 'AquaTanker Co' } });
  assert.equal(goodApprove.status, 200);

  const shortageRes = await request(app)
    .get('/api/shortages')
    .set('Authorization', `Bearer ${managerToken}`);
  assert.equal(shortageRes.status, 200);
  assert.equal(shortageRes.body.data.forecast.estimatedDaysRemaining, null);
});
