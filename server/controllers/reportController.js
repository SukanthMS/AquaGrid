import mongoose from 'mongoose';
import Papa from 'papaparse';
import PDFDocument from 'pdfkit';
import { Household } from '../models/Household.js';
import { LeakageAlert } from '../models/LeakageAlert.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { MeterReading } from '../models/MeterReading.js';
import { Organization } from '../models/Organization.js';
import { ShortageIncident } from '../models/ShortageIncident.js';
import { TankReading } from '../models/TankReading.js';
import { WaterBill } from '../models/WaterBill.js';
import { WaterDistribution } from '../models/WaterDistribution.js';
import { recordAudit } from '../services/auditService.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const REPORT_TYPES = [
  'daily-consumption',
  'monthly-consumption',
  'building-wise',
  'household-wise',
  'distribution',
  'tank-monitoring',
  'leakage-alerts',
  'maintenance',
  'billing',
  'water-shortage',
];

const buildReportDataset = async ({ organizationId, type, startDate, endDate, buildingId }) => {
  if (!REPORT_TYPES.includes(type)) {
    throw new ApiError(400, `Unsupported report type: ${type}`);
  }

  const orgObjectId = new mongoose.Types.ObjectId(organizationId);
  const dateFilter = {};
  if (startDate) dateFilter.$gte = new Date(startDate);
  if (endDate) dateFilter.$lte = new Date(endDate);
  const hasDateFilter = Object.keys(dateFilter).length > 0;
  const buildingObjId = buildingId ? new mongoose.Types.ObjectId(buildingId) : null;

  switch (type) {
    case 'daily-consumption': {
      const match = { organizationId: orgObjectId };
      if (hasDateFilter) match.recordedAt = dateFilter;
      if (buildingObjId) match.buildingId = buildingObjId;
      const rows = await MeterReading.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$recordedAt' } },
            consumptionM3: { $sum: '$consumptionM3' },
            readings: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
      ]);
      return {
        title: 'Daily Water Consumption Report',
        columns: ['Date', 'Consumption (m3)', 'Readings Count'],
        rows: rows.map((r) => ({
          Date: r._id,
          'Consumption (m3)': Number(r.consumptionM3.toFixed(2)),
          'Readings Count': r.readings,
        })),
      };
    }

    case 'monthly-consumption': {
      const match = { organizationId: orgObjectId };
      if (hasDateFilter) match.recordedAt = dateFilter;
      if (buildingObjId) match.buildingId = buildingObjId;
      const rows = await MeterReading.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$recordedAt' } },
            consumptionM3: { $sum: '$consumptionM3' },
            readings: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
      ]);
      return {
        title: 'Monthly Water Consumption Report',
        columns: ['Month', 'Consumption (m3)', 'Readings Count'],
        rows: rows.map((r) => ({
          Month: r._id,
          'Consumption (m3)': Number(r.consumptionM3.toFixed(2)),
          'Readings Count': r.readings,
        })),
      };
    }

    case 'building-wise': {
      const match = { organizationId: orgObjectId, buildingId: { $ne: null } };
      if (hasDateFilter) match.recordedAt = dateFilter;
      if (buildingObjId) match.buildingId = buildingObjId;
      const rows = await MeterReading.aggregate([
        { $match: match },
        { $group: { _id: '$buildingId', consumptionM3: { $sum: '$consumptionM3' }, readings: { $sum: 1 } } },
        { $lookup: { from: 'buildings', localField: '_id', foreignField: '_id', as: 'b' } },
        { $unwind: '$b' },
        { $sort: { consumptionM3: -1 } },
      ]);
      return {
        title: 'Building-wise Water Consumption Report',
        columns: ['Building Code', 'Building Name', 'Consumption (m3)', 'Readings Count'],
        rows: rows.map((r) => ({
          'Building Code': r.b.code,
          'Building Name': r.b.name,
          'Consumption (m3)': Number(r.consumptionM3.toFixed(2)),
          'Readings Count': r.readings,
        })),
      };
    }

    case 'household-wise': {
      const hFilter = { organizationId };
      if (buildingId) hFilter.buildingId = buildingId;
      const households = await Household.find(hFilter).populate('buildingId', 'name code');
      const consAgg = await MeterReading.aggregate([
        {
          $match: {
            organizationId: orgObjectId,
            householdId: { $in: households.map((h) => h._id) },
            ...(hasDateFilter ? { recordedAt: dateFilter } : {}),
          },
        },
        { $group: { _id: '$householdId', consumptionM3: { $sum: '$consumptionM3' } } },
      ]);
      const cMap = Object.fromEntries(consAgg.map((c) => [c._id.toString(), c.consumptionM3]));
      return {
        title: 'Household-wise Water Consumption Report',
        columns: ['Building', 'Household', 'Floor', 'Occupants', 'Consumption (m3)'],
        rows: households.map((h) => ({
          Building: h.buildingId?.name || '—',
          Household: h.householdNumber,
          Floor: h.floor,
          Occupants: h.occupantsCount,
          'Consumption (m3)': Number((cMap[h._id.toString()] || 0).toFixed(2)),
        })),
      };
    }

    case 'distribution': {
      const filter = { organizationId };
      if (hasDateFilter) filter.distributionDate = dateFilter;
      if (buildingId) filter.destinationBuildingId = buildingId;
      const rows = await WaterDistribution.find(filter)
        .populate('sourceTankId', 'name tankCode')
        .populate('destinationBuildingId', 'name')
        .sort({ distributionDate: -1 })
        .limit(500);
      return {
        title: 'Water Distribution Report',
        columns: ['Code', 'Source Tank', 'Destination', 'Allocated (L)', 'Distributed (L)', 'Status', 'Date'],
        rows: rows.map((r) => ({
          Code: r.distributionCode,
          'Source Tank': r.sourceTankId?.name || '—',
          Destination: r.destinationBuildingId?.name || 'Household',
          'Allocated (L)': r.allocatedLitres,
          'Distributed (L)': r.distributedLitres,
          Status: r.status,
          Date: new Date(r.distributionDate).toISOString().slice(0, 10),
        })),
      };
    }

    case 'tank-monitoring': {
      const filter = { organizationId };
      if (hasDateFilter) filter.recordedAt = dateFilter;
      const rows = await TankReading.find(filter)
        .populate('tankId', 'name tankCode')
        .sort({ recordedAt: -1 })
        .limit(500);
      return {
        title: 'Tank Monitoring Report',
        columns: ['Tank', 'Change Type', 'Delta (L)', 'New Level (L)', 'Source', 'Recorded At'],
        rows: rows.map((r) => ({
          Tank: r.tankId?.name || '—',
          'Change Type': r.changeType,
          'Delta (L)': r.deltaLitres,
          'New Level (L)': r.newQuantityLitres,
          Source: r.source,
          'Recorded At': new Date(r.recordedAt).toISOString().slice(0, 16).replace('T', ' '),
        })),
      };
    }

    case 'leakage-alerts': {
      const filter = { organizationId };
      if (hasDateFilter) filter.detectedAt = dateFilter;
      if (buildingId) filter.buildingId = buildingId;
      const rows = await LeakageAlert.find(filter)
        .populate('buildingId', 'name')
        .populate('meterId', 'meterCode')
        .sort({ detectedAt: -1 })
        .limit(500);
      return {
        title: 'Leakage & Anomaly Report',
        columns: ['Alert Code', 'Category', 'Severity', 'Status', 'Building', 'Detected', 'Expected'],
        rows: rows.map((r) => ({
          'Alert Code': r.alertCode,
          Category: r.category,
          Severity: r.severity,
          Status: r.status,
          Building: r.buildingId?.name || 'Organization',
          Detected: `${r.detectedValue} ${r.unit}`,
          Expected: `${r.expectedValue} ${r.unit}`,
        })),
      };
    }

    case 'maintenance': {
      const filter = { organizationId };
      if (hasDateFilter) filter.createdAt = dateFilter;
      if (buildingId) filter.buildingId = buildingId;
      const rows = await MaintenanceComplaint.find(filter)
        .populate('assignedStaffId', 'name')
        .sort({ createdAt: -1 })
        .limit(500);
      return {
        title: 'Maintenance & Complaints Report',
        columns: ['Complaint Code', 'Category', 'Priority', 'Status', 'Assigned Staff', 'Created'],
        rows: rows.map((r) => ({
          'Complaint Code': r.complaintCode,
          Category: r.category,
          Priority: r.priority,
          Status: r.status,
          'Assigned Staff': r.assignedStaffId?.name || 'Unassigned',
          Created: new Date(r.createdAt).toISOString().slice(0, 10),
        })),
      };
    }

    case 'billing': {
      const filter = { organizationId };
      if (buildingId) filter.buildingId = buildingId;
      const rows = await WaterBill.find(filter)
        .populate('householdId', 'householdNumber')
        .sort({ billingPeriod: -1 })
        .limit(500);
      return {
        title: 'Water Billing Report',
        columns: ['Bill Code', 'Household', 'Period', 'Usage (m3)', 'Total Amount', 'Paid', 'Status'],
        rows: rows.map((r) => ({
          'Bill Code': r.billCode,
          Household: r.householdId?.householdNumber || '—',
          Period: r.billingPeriod,
          'Usage (m3)': r.totalConsumptionM3,
          'Total Amount': r.totalAmount,
          Paid: r.amountPaid,
          Status: r.paymentStatus,
        })),
      };
    }

    case 'water-shortage': {
      const filter = { organizationId };
      if (hasDateFilter) filter.startedAt = dateFilter;
      const rows = await ShortageIncident.find(filter).sort({ startedAt: -1 }).limit(200);
      return {
        title: 'Water Shortage Report',
        columns: ['Incident Code', 'Title', 'Severity', 'Status', 'Available Reserve (L)', 'Est. Days'],
        rows: rows.map((r) => ({
          'Incident Code': r.incidentCode,
          Title: r.title,
          Severity: r.severity,
          Status: r.status,
          'Available Reserve (L)': r.availableLitresAtTime,
          'Est. Days': r.estimatedDaysRemaining ?? 'Unavailable',
        })),
      };
    }
  }
};

export const previewReport = asyncHandler(async (req, res) => {
  const { type = 'daily-consumption', startDate, endDate, buildingId } = req.query;
  const dataset = await buildReportDataset({
    organizationId: req.orgId,
    type,
    startDate,
    endDate,
    buildingId,
  });

  return sendSuccess(res, {
    message: 'Report generated',
    data: dataset,
  });
});

export const exportReport = asyncHandler(async (req, res) => {
  const { type = 'daily-consumption', format = 'csv', startDate, endDate, buildingId } = req.query;
  const dataset = await buildReportDataset({
    organizationId: req.orgId,
    type,
    startDate,
    endDate,
    buildingId,
  });

  await recordAudit({
    req,
    organizationId: req.orgId,
    action: 'REPORT_EXPORT',
    entityType: 'Report',
    summary: `Exported ${type} report as ${format.toUpperCase()}`,
  });

  if (format === 'csv') {
    const sanitizeCsvCell = (val) => {
      if (typeof val === 'string' && /^[=+\-@\t\r]/.test(val)) {
        return `'${val}`;
      }
      return val;
    };
    const sanitizedRows = dataset.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, sanitizeCsvCell(v)])
      )
    );
    const csv = Papa.unparse({
      fields: dataset.columns,
      data: sanitizedRows,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="aquagrid-${type}.csv"`);
    return res.status(200).send(csv);
  }

  if (format === 'pdf') {
    const org = await Organization.findById(req.orgId).select('name code');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="aquagrid-${type}.pdf"`);

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    doc.pipe(res);

    doc.fontSize(18).fillColor('#0B1F3A').text('AquaGrid Operational Report');
    doc.fontSize(12).fillColor('#0284C7').text(dataset.title);
    doc
      .fontSize(9)
      .fillColor('#475569')
      .text(`Organization: ${org?.name || ''} (${org?.code || ''}) | Generated: ${new Date().toISOString()}`);
    doc.moveDown();

    if (!dataset.rows.length) {
      doc.fontSize(11).fillColor('#334155').text('No matching database records found for the selected filters.');
    } else {
      const colWidth = Math.floor(515 / Math.max(1, dataset.columns.length));
      // Header row
      let y = doc.y;
      doc.fontSize(8).fillColor('#0F172A');
      dataset.columns.forEach((col, i) => {
        doc.text(col, 40 + i * colWidth, y, { width: colWidth - 4, ellipsis: true });
      });
      doc.moveTo(40, y + 14).lineTo(555, y + 14).stroke('#CBD5E1');
      y += 18;

      for (const row of dataset.rows.slice(0, 150)) {
        if (y > 760) {
          doc.addPage();
          y = 40;
        }
        doc.fontSize(8).fillColor('#334155');
        dataset.columns.forEach((col, i) => {
          doc.text(String(row[col] ?? '—'), 40 + i * colWidth, y, {
            width: colWidth - 4,
            ellipsis: true,
          });
        });
        y += 16;
      }
    }

    doc.end();
    return;
  }

  throw new ApiError(400, 'Format must be csv or pdf');
});
