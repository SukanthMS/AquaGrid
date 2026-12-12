import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import {
  ALERT_SEVERITIES,
  COMPLAINT_STATUSES,
  DISTRIBUTION_STATUSES,
  NOTIFICATION_TYPES,
  PAYMENT_STATUSES,
  READING_SOURCES,
  ROLES,
  TANKER_STATUSES,
} from '../config/constants.js';
import { AuditLog } from '../models/AuditLog.js';
import { Building } from '../models/Building.js';
import { Household } from '../models/Household.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MaintenanceTask } from '../models/MaintenanceTask.js';
import { MeterReading } from '../models/MeterReading.js';
import { Notification } from '../models/Notification.js';
import { Organization } from '../models/Organization.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { ShortageIncident } from '../models/ShortageIncident.js';
import { TankReading } from '../models/TankReading.js';
import { TankerRequest } from '../models/TankerRequest.js';
import { User } from '../models/User.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterDistribution } from '../models/WaterDistribution.js';
import { WaterMeter } from '../models/WaterMeter.js';
import { WaterTank } from '../models/WaterTank.js';
import { WaterTariff } from '../models/WaterTariff.js';

const DEMO_MODELS = [
  AuditLog,
  Notification,
  PaymentTransaction,
  WaterBill,
  WaterTariff,
  MaintenanceTask,
  MaintenanceComplaint,
  TankerRequest,
  ShortageIncident,
  LeakageAlert,
  WaterDistribution,
  TankReading,
  WaterTank,
  MeterReading,
  WaterMeter,
  Household,
  Building,
  User,
  Organization,
];

const clearDemoDataOnly = async () => {
  for (const Model of DEMO_MODELS) {
    await Model.deleteMany({ isDemoData: true });
  }
  console.log('[Seed] Cleared existing DEMO DATA records (production records untouched).');
};

const runSeed = async () => {
  const isReset = process.argv.includes('--reset');
  await connectDB();
  console.log('[Seed] Connected to MongoDB');

  if (isReset) {
    await clearDemoDataOnly();
  } else {
    const existing = await Organization.findOne({ code: 'GVRC' });
    if (existing) {
      console.log(
        '[Seed] Green Valley Residential Community (GVRC) already exists. Use `npm run seed:reset` to refresh demo data safely.'
      );
      await mongoose.disconnect();
      return;
    }
  }

  // 1. Platform Super Admin (Demo)
  let superAdmin = await User.findOne({ email: 'superadmin@aquagrid.demo' });
  if (!superAdmin) {
    superAdmin = await User.create({
      name: 'Demo Super Admin',
      email: 'superadmin@aquagrid.demo',
      passwordHash: 'AquaGrid@123',
      phone: '+91 9000000001',
      role: ROLES.SUPER_ADMIN,
      status: 'ACTIVE',
      isDemoData: true,
    });
  }

  // 2. Sample Organization: Green Valley Residential Community
  const org = await Organization.create({
    name: 'Green Valley Residential Community',
    code: 'GVRC',
    type: 'GATED_COMMUNITY',
    address: '148 Green Valley Avenue, Whitefield',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560066',
    contactEmail: 'admin@greenvalley.demo',
    contactNumber: '+91 80 4123 9000',
    location: { lat: 12.9698, lng: 77.75 },
    status: 'ACTIVE',
    isDemoData: true,
  });

  // 3. Organization Staff
  const orgAdmin = await User.create({
    name: 'Rajesh Nair (DEMO)',
    email: 'orgadmin@greenvalley.demo',
    passwordHash: 'AquaGrid@123',
    phone: '+91 9845011101',
    role: ROLES.ORG_ADMIN,
    organizationId: org._id,
    isDemoData: true,
  });
  org.adminUserId = orgAdmin._id;
  await org.save();

  const waterManager = await User.create({
    name: 'Meera Krishnan (DEMO)',
    email: 'watermanager@greenvalley.demo',
    passwordHash: 'AquaGrid@123',
    phone: '+91 9845011102',
    role: ROLES.WATER_MANAGER,
    organizationId: org._id,
    isDemoData: true,
  });

  const maintStaff1 = await User.create({
    name: 'Karthik Gowda (DEMO)',
    email: 'maintenance@greenvalley.demo',
    passwordHash: 'AquaGrid@123',
    phone: '+91 9845011103',
    role: ROLES.MAINTENANCE_STAFF,
    organizationId: org._id,
    isDemoData: true,
  });

  // 4. 3 Buildings, 5 Floors each
  const buildingDefs = [
    { name: 'Cedar Tower', code: 'CDR', lat: 12.9704, lng: 77.7495 },
    { name: 'Maple Tower', code: 'MPL', lat: 12.9699, lng: 77.7506 },
    { name: 'Oak Tower', code: 'OAK', lat: 12.9691, lng: 77.7501 },
  ];

  const buildings = [];
  for (const bd of buildingDefs) {
    const b = await Building.create({
      organizationId: org._id,
      name: bd.name,
      code: bd.code,
      totalFloors: 5,
      floors: ['Floor 1', 'Floor 2', 'Floor 3', 'Floor 4', 'Floor 5'],
      address: `${bd.name}, Green Valley`,
      location: { lat: bd.lat, lng: bd.lng },
      status: 'ACTIVE',
      isDemoData: true,
    });
    buildings.push(b);
  }

  // 5. 30 Households (10 per building, 2 per floor) + Sample Residents
  const households = [];
  const residents = [];

  for (let bIdx = 0; bIdx < buildings.length; bIdx += 1) {
    const b = buildings[bIdx];
    for (let floorNum = 1; floorNum <= 5; floorNum += 1) {
      for (let unitIdx = 1; unitIdx <= 2; unitIdx += 1) {
        const idx = households.length + 1;
        const unitCode = `${b.code}-${floorNum}0${unitIdx}`;

        // Create resident user for first 6 households + primary demo resident on household 1
        let residentUser = null;
        if (idx <= 6) {
          residentUser = await User.create({
            name: idx === 1 ? 'Ananya Sharma (DEMO)' : `Resident ${unitCode} (DEMO)`,
            email: idx === 1 ? 'resident@greenvalley.demo' : `resident.${unitCode.toLowerCase()}@greenvalley.demo`,
            passwordHash: 'AquaGrid@123',
            phone: `+91 98450200${String(idx).padStart(2, '0')}`,
            role: ROLES.RESIDENT,
            organizationId: org._id,
            isDemoData: true,
          });
          residents.push(residentUser);
        }

        const hh = await Household.create({
          organizationId: org._id,
          buildingId: b._id,
          householdNumber: unitCode,
          floor: `Floor ${floorNum}`,
          residentUserId: residentUser?._id || null,
          occupantsCount: 2 + (idx % 4),
          connectionType: 'RESIDENTIAL',
          status: 'ACTIVE',
          assignmentHistory: residentUser
            ? [
                {
                  residentUserId: residentUser._id,
                  residentName: residentUser.name,
                  residentEmail: residentUser.email,
                  action: 'ASSIGNED',
                  performedBy: orgAdmin._id,
                  reason: 'Initial DEMO DATA assignment',
                },
              ]
            : [],
          isDemoData: true,
        });

        if (residentUser) {
          residentUser.householdId = hh._id;
          residentUser.assignmentStatus = 'ASSIGNED';
          await residentUser.save();
        }
        households.push(hh);
      }
    }
  }

  // 6. Water Meters (Main building meters + Household meters + Common Area meter)
  const mainMeters = [];
  for (const b of buildings) {
    const m = await WaterMeter.create({
      organizationId: org._id,
      meterCode: `MTR-MAIN-${b.code}`,
      serialNumber: `SN-MAIN-${b.code}-01`,
      meterType: 'MAIN_BUILDING',
      buildingId: b._id,
      locationDescription: `${b.name} Ground Riser`,
      initialReadingM3: 1000,
      currentReadingM3: 1000,
      isDemoData: true,
    });
    mainMeters.push(m);
  }

  const commonMeter = await WaterMeter.create({
    organizationId: org._id,
    meterCode: 'MTR-COMMON-01',
    serialNumber: 'SN-CMN-001',
    meterType: 'COMMON_AREA',
    buildingId: buildings[0]._id,
    locationDescription: 'Clubhouse & Landscape Irrigation',
    initialReadingM3: 250,
    currentReadingM3: 250,
    isDemoData: true,
  });

  const hhMeters = [];
  for (let i = 0; i < households.length; i += 1) {
    const hh = households[i];
    const m = await WaterMeter.create({
      organizationId: org._id,
      meterCode: `MTR-${hh.householdNumber}`,
      serialNumber: `SN-HH-${String(i + 1).padStart(3, '0')}`,
      meterType: 'HOUSEHOLD',
      buildingId: hh.buildingId,
      householdId: hh._id,
      locationDescription: `${hh.floor}, Shaft ${hh.householdNumber}`,
      initialReadingM3: 100 + i * 5,
      currentReadingM3: 100 + i * 5,
      isDemoData: true,
    });
    hhMeters.push(m);
  }

  // 7. Historical Meter Readings (10 days) - internally consistent
  const now = new Date();
  const readingDocs = [];
  const buildingDailySums = {
    [buildings[0]._id.toString()]: Array(10).fill(0),
    [buildings[1]._id.toString()]: Array(10).fill(0),
    [buildings[2]._id.toString()]: Array(10).fill(0),
  };

  for (let mIdx = 0; mIdx < hhMeters.length; mIdx += 1) {
    const meter = hhMeters[mIdx];
    let runningVal = meter.initialReadingM3;

    for (let dayOffset = 9; dayOffset >= 0; dayOffset -= 1) {
      const recDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dayOffset, 9, 0, 0)
      );
      // Normal household usage 0.45 - 0.85 m³/day; deliberate spike on unit 3 on latest day
      const isSpike = mIdx === 2 && dayOffset === 0;
      const usage = isSpike ? 3.2 : Number((0.45 + ((mIdx + dayOffset) % 5) * 0.09).toFixed(2));
      const prevVal = runningVal;
      runningVal = Number((runningVal + usage).toFixed(2));

      buildingDailySums[meter.buildingId.toString()][9 - dayOffset] += usage;

      readingDocs.push({
        organizationId: org._id,
        meterId: meter._id,
        buildingId: meter.buildingId,
        householdId: meter.householdId,
        previousReadingM3: prevVal,
        readingValueM3: runningVal,
        consumptionM3: usage,
        enteredValue: runningVal,
        enteredUnit: 'M3',
        recordedAt: recDate,
        source: READING_SOURCES.MANUAL,
        isFlaggedHigh: isSpike,
        flagReason: isSpike ? 'Demo anomalous usage spike (>3x baseline)' : '',
        recordedBy: waterManager._id,
        notes: 'DEMO DATA historical reading',
        isDemoData: true,
      });
    }
    meter.currentReadingM3 = runningVal;
    meter.lastReadingAt = now;
    await meter.save();
  }

  // Main building meter readings matching sub-meters + small common/unaccounted delta
  for (let bIdx = 0; bIdx < mainMeters.length; bIdx += 1) {
    const meter = mainMeters[bIdx];
    const bIdStr = meter.buildingId.toString();
    let runningVal = meter.initialReadingM3;
    for (let dayOffset = 9; dayOffset >= 0; dayOffset -= 1) {
      const recDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dayOffset, 9, 30, 0)
      );
      const subSum = buildingDailySums[bIdStr][9 - dayOffset];
      // Add 8% distribution loss on Cedar/Maple, 22% imbalance on Oak Tower for demo alert realism
      const factor = bIdx === 2 ? 1.25 : 1.08;
      const usage = Number((subSum * factor).toFixed(2));
      const prevVal = runningVal;
      runningVal = Number((runningVal + usage).toFixed(2));

      readingDocs.push({
        organizationId: org._id,
        meterId: meter._id,
        buildingId: meter.buildingId,
        householdId: null,
        previousReadingM3: prevVal,
        readingValueM3: runningVal,
        consumptionM3: usage,
        enteredValue: runningVal,
        enteredUnit: 'M3',
        recordedAt: recDate,
        source: READING_SOURCES.MANUAL,
        recordedBy: waterManager._id,
        notes: 'DEMO DATA building main meter reading',
        isDemoData: true,
      });
    }
    meter.currentReadingM3 = runningVal;
    meter.lastReadingAt = now;
    await meter.save();
  }

  await MeterReading.insertMany(readingDocs);

  // 8. Water Tanks + Tank Readings
  const sumpTank = await WaterTank.create({
    organizationId: org._id,
    tankCode: 'TNK-UG-01',
    name: 'Central Underground Sump (DEMO)',
    tankType: 'UNDERGROUND',
    capacityLitres: 100000,
    currentQuantityLitres: 72000,
    minThresholdLitres: 20000,
    maxThresholdLitres: 95000,
    location: { lat: 12.9699, lng: 77.7498 },
    isDemoData: true,
  });

  const cedarOHT = await WaterTank.create({
    organizationId: org._id,
    tankCode: 'TNK-OH-CDR',
    name: 'Cedar Tower Overhead Tank (DEMO)',
    buildingId: buildings[0]._id,
    tankType: 'OVERHEAD',
    capacityLitres: 30000,
    currentQuantityLitres: 21500,
    minThresholdLitres: 6000,
    maxThresholdLitres: 28500,
    location: { lat: 12.9705, lng: 77.7496 },
    isDemoData: true,
  });

  const emergencyTank = await WaterTank.create({
    organizationId: org._id,
    tankCode: 'TNK-EM-01',
    name: 'Emergency Reserve Reservoir (DEMO)',
    tankType: 'EMERGENCY_STORAGE',
    capacityLitres: 50000,
    currentQuantityLitres: 44000,
    minThresholdLitres: 15000,
    maxThresholdLitres: 48000,
    location: { lat: 12.9693, lng: 77.7503 },
    isDemoData: true,
  });

  await TankReading.insertMany([
    {
      organizationId: org._id,
      tankId: sumpTank._id,
      changeType: 'INFLOW',
      previousQuantityLitres: 50000,
      deltaLitres: 22000,
      newQuantityLitres: 72000,
      source: 'MANUAL',
      recordedBy: waterManager._id,
      notes: 'DEMO DATA municipal supply inflow',
      isDemoData: true,
    },
    {
      organizationId: org._id,
      tankId: cedarOHT._id,
      changeType: 'INFLOW',
      previousQuantityLitres: 15000,
      deltaLitres: 6500,
      newQuantityLitres: 21500,
      source: 'MANUAL',
      recordedBy: waterManager._id,
      notes: 'DEMO DATA sump pump transfer',
      isDemoData: true,
    },
  ]);

  // 9. Distribution Records
  await WaterDistribution.insertMany([
    {
      organizationId: org._id,
      distributionCode: 'DST-DEMO01',
      sourceTankId: sumpTank._id,
      destinationBuildingId: buildings[0]._id,
      allocatedLitres: 8000,
      distributedLitres: 8000,
      distributionDate: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      responsibleStaffId: waterManager._id,
      status: DISTRIBUTION_STATUSES.COMPLETED,
      notes: 'DEMO DATA morning building supply',
      createdBy: orgAdmin._id,
      isDemoData: true,
    },
    {
      organizationId: org._id,
      distributionCode: 'DST-DEMO02',
      sourceTankId: sumpTank._id,
      destinationBuildingId: buildings[1]._id,
      allocatedLitres: 7500,
      distributedLitres: 0,
      distributionDate: new Date(now.getTime() + 6 * 60 * 60 * 1000),
      responsibleStaffId: waterManager._id,
      status: DISTRIBUTION_STATUSES.APPROVED,
      notes: 'DEMO DATA evening scheduled supply',
      createdBy: waterManager._id,
      isDemoData: true,
    },
  ]);

  // 10. Sample Leakage Alert & Tanker Request
  await LeakageAlert.create({
    organizationId: org._id,
    alertCode: 'ALT-DEMO01',
    category: 'SUDDEN_CONSUMPTION_INCREASE',
    buildingId: buildings[0]._id,
    householdId: households[2]._id,
    meterId: hhMeters[2]._id,
    detectedValue: 3.2,
    expectedValue: 0.63,
    unit: 'm³',
    severity: ALERT_SEVERITIES.HIGH,
    explanation: 'DEMO DATA: Sudden consumption spike detected on CDR-201 requiring physical inspection.',
    recommendedAction: 'Inspect bathroom flush tanks and balcony utility tap.',
    status: 'NEW',
    isDemoData: true,
  });

  await TankerRequest.create({
    organizationId: org._id,
    requestCode: 'TNK-DEMO01',
    requestedByUserId: residents[0]._id,
    householdId: households[0]._id,
    buildingId: buildings[0]._id,
    requiredLitres: 5000,
    reason: 'DEMO DATA: Supplementary water request for weekend maintenance',
    requestedDate: new Date(now.getTime() + 48 * 60 * 60 * 1000),
    deliveryAddress: 'Cedar Tower Gate 1',
    location: { lat: 12.9702, lng: 77.7492 },
    status: TANKER_STATUSES.APPROVED,
    reviewedBy: waterManager._id,
    isDemoData: true,
  });

  // 11. Sample Complaints & Maintenance Task
  const cmp1 = await MaintenanceComplaint.create({
    organizationId: org._id,
    complaintCode: 'CMP-DEMO01',
    reporterUserId: residents[0]._id,
    buildingId: buildings[0]._id,
    householdId: households[0]._id,
    category: 'WATER_LEAKAGE',
    description: 'DEMO DATA: Slow seepage observed near Cedar Tower 1st floor riser shaft.',
    locationDescription: 'Cedar Tower, Floor 1 Shaft',
    location: { lat: 12.9703, lng: 77.7497 },
    priority: 'HIGH',
    assignedStaffId: maintStaff1._id,
    status: COMPLAINT_STATUSES.ASSIGNED,
    isDemoData: true,
  });

  await MaintenanceTask.create({
    organizationId: org._id,
    taskCode: 'TSK-DEMO01',
    complaintId: cmp1._id,
    assignedStaffId: maintStaff1._id,
    assignedBy: orgAdmin._id,
    status: 'ASSIGNED',
    isDemoData: true,
  });

  // 12. Tariff, Sample Bills & Payment Transaction
  const tariff = await WaterTariff.create({
    organizationId: org._id,
    name: 'Residential Standard Tariff (DEMO)',
    connectionType: 'ALL',
    fixedCharge: 150,
    ratePerM3: 35,
    isActive: true,
    isDemoData: true,
  });

  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const dueDate = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const bill1 = await WaterBill.create({
    organizationId: org._id,
    billCode: `BILL-DEMO-01`,
    householdId: households[0]._id,
    buildingId: buildings[0]._id,
    billingPeriod: period,
    previousReadingM3: hhMeters[0].initialReadingM3,
    currentReadingM3: hhMeters[0].currentReadingM3,
    totalConsumptionM3: Number((hhMeters[0].currentReadingM3 - hhMeters[0].initialReadingM3).toFixed(2)),
    tariffId: tariff._id,
    tariffName: tariff.name,
    ratePerM3: tariff.ratePerM3,
    fixedCharges: tariff.fixedCharge,
    variableCharges: Number(
      ((hhMeters[0].currentReadingM3 - hhMeters[0].initialReadingM3) * tariff.ratePerM3).toFixed(2)
    ),
    totalAmount: Number(
      (
        tariff.fixedCharge +
        (hhMeters[0].currentReadingM3 - hhMeters[0].initialReadingM3) * tariff.ratePerM3
      ).toFixed(2)
    ),
    amountPaid: 150,
    dueDate,
    paymentStatus: PAYMENT_STATUSES.PARTIALLY_PAID,
    generatedBy: orgAdmin._id,
    notes: 'DEMO DATA monthly bill',
    isDemoData: true,
  });

  await PaymentTransaction.create({
    organizationId: org._id,
    transactionCode: 'TXN-DEMO01',
    billId: bill1._id,
    householdId: households[0]._id,
    amount: 150,
    paymentMethod: 'UPI',
    referenceNumber: 'UPI-DEMO-9012',
    recordedBy: orgAdmin._id,
    notes: 'DEMO DATA partial payment',
    isDemoData: true,
  });

  // 13. Sample Notifications & Audit Log
  await Notification.insertMany([
    {
      organizationId: org._id,
      recipientUserId: residents[0]._id,
      type: NOTIFICATION_TYPES.NEW_BILL,
      title: `New Water Bill (${period}) [DEMO]`,
      message: `Bill ${bill1.billCode} generated for ${bill1.totalConsumptionM3} m³.`,
      entityType: 'WaterBill',
      entityId: bill1._id.toString(),
      isDemoData: true,
    },
    {
      organizationId: org._id,
      recipientUserId: orgAdmin._id,
      type: NOTIFICATION_TYPES.UNUSUAL_CONSUMPTION,
      title: 'Spike Anomaly Detected on CDR-201 [DEMO]',
      message: 'Unusual usage spike of 3.2 m³ recorded on MTR-CDR-201.',
      severity: 'WARNING',
      isDemoData: true,
    },
  ]);

  await AuditLog.create({
    userId: orgAdmin._id,
    userName: orgAdmin.name,
    role: orgAdmin.role,
    organizationId: org._id,
    action: 'DEMO_DATA_SEEDED',
    entityType: 'Organization',
    entityId: org._id.toString(),
    summary: 'Seeded Green Valley Residential Community (DEMO DATA)',
    isDemoData: true,
  });

  console.log('\n[Seed] Successfully seeded Green Valley Residential Community (DEMO DATA):');
  console.log('  Super Admin:       superadmin@aquagrid.demo   / AquaGrid@123');
  console.log('  Org Admin:         orgadmin@greenvalley.demo  / AquaGrid@123');
  console.log('  Water Manager:     watermanager@greenvalley.demo / AquaGrid@123');
  console.log('  Maintenance Staff: maintenance@greenvalley.demo  / AquaGrid@123');
  console.log('  Resident (CDR-101): resident@greenvalley.demo    / AquaGrid@123');
  console.log('  Org Code for Self-Registration: GVRC\n');

  await mongoose.disconnect();
};

runSeed().catch((err) => {
  console.error('[Seed Error]', err);
  process.exit(1);
});
