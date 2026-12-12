import { ROLES } from '../config/constants.js';
import { Building } from '../models/Building.js';
import { MaintenanceComplaint } from '../models/MaintenanceComplaint.js';
import { Organization } from '../models/Organization.js';
import { TankerRequest } from '../models/TankerRequest.js';
import { WaterTank } from '../models/WaterTank.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMapLocations = asyncHandler(async (req, res) => {
  const isResident = req.user.role === ROLES.RESIDENT;

  const tankerFilter = {
    organizationId: req.orgId,
    status: { $in: ['PENDING', 'APPROVED', 'SCHEDULED', 'IN_TRANSIT'] },
    ...(isResident ? { requestedByUserId: req.user._id } : {}),
  };

  const complaintFilter = {
    organizationId: req.orgId,
    status: { $in: ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS'] },
    ...(isResident ? { reporterUserId: req.user._id } : {}),
  };

  const [org, buildings, tanks, tankers, complaints] = await Promise.all([
    Organization.findById(req.orgId).select('name address city state location'),
    Building.find({ organizationId: req.orgId, status: 'ACTIVE' }).select('name code address location'),
    WaterTank.find({ organizationId: req.orgId, status: 'ACTIVE' }).select(
      'name tankCode tankType currentQuantityLitres capacityLitres location'
    ),
    TankerRequest.find(tankerFilter).select('requestCode deliveryAddress requiredLitres status location'),
    MaintenanceComplaint.find(complaintFilter).select(
      'complaintCode category priority locationDescription status location'
    ),
  ]);

  const markers = [];
  const unmapped = [];

  if (org?.location?.lat != null && org?.location?.lng != null) {
    markers.push({
      id: org._id,
      type: 'ORGANIZATION',
      title: org.name,
      subtitle: `${org.address}, ${org.city}`,
      lat: org.location.lat,
      lng: org.location.lng,
    });
  }

  for (const b of buildings) {
    if (b.location?.lat != null && b.location?.lng != null) {
      markers.push({
        id: b._id,
        type: 'BUILDING',
        title: `${b.name} (${b.code})`,
        subtitle: b.address || 'Building',
        lat: b.location.lat,
        lng: b.location.lng,
      });
    } else {
      unmapped.push({ id: b._id, type: 'BUILDING', name: `${b.name} (${b.code})` });
    }
  }

  for (const t of tanks) {
    if (t.location?.lat != null && t.location?.lng != null) {
      markers.push({
        id: t._id,
        type: 'TANK',
        title: `${t.name} (${t.tankCode})`,
        subtitle: `${t.currentQuantityLitres} / ${t.capacityLitres} L`,
        lat: t.location.lat,
        lng: t.location.lng,
      });
    } else {
      unmapped.push({ id: t._id, type: 'TANK', name: `${t.name} (${t.tankCode})` });
    }
  }

  for (const tk of tankers) {
    if (tk.location?.lat != null && tk.location?.lng != null) {
      markers.push({
        id: tk._id,
        type: 'TANKER',
        title: `Tanker ${tk.requestCode} (${tk.status})`,
        subtitle: `${tk.requiredLitres} L • ${tk.deliveryAddress}`,
        lat: tk.location.lat,
        lng: tk.location.lng,
      });
    }
  }

  for (const c of complaints) {
    if (c.location?.lat != null && c.location?.lng != null) {
      markers.push({
        id: c._id,
        type: 'COMPLAINT',
        title: `${c.complaintCode} (${c.priority})`,
        subtitle: `${c.category.replace(/_/g, ' ')} • ${c.locationDescription}`,
        lat: c.location.lat,
        lng: c.location.lng,
      });
    }
  }

  return sendSuccess(res, {
    message: 'Map locations retrieved',
    data: { markers, unmapped },
  });
});
