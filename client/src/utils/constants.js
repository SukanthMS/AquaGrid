export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ORG_ADMIN: 'ORG_ADMIN',
  WATER_MANAGER: 'WATER_MANAGER',
  MAINTENANCE_STAFF: 'MAINTENANCE_STAFF',
  RESIDENT: 'RESIDENT',
};

export const ROLE_HOME_PATHS = {
  SUPER_ADMIN: '/super-admin',
  ORG_ADMIN: '/admin',
  WATER_MANAGER: '/manager',
  MAINTENANCE_STAFF: '/maintenance',
  RESIDENT: '/resident',
};

export const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  ORG_ADMIN: 'Organization Admin',
  WATER_MANAGER: 'Water Manager',
  MAINTENANCE_STAFF: 'Maintenance Staff',
  RESIDENT: 'Resident',
};

export const ORGANIZATION_TYPES = [
  { value: 'APARTMENT', label: 'Apartment' },
  { value: 'GATED_COMMUNITY', label: 'Gated Community' },
  { value: 'COLLEGE', label: 'College / Campus' },
  { value: 'COMMERCIAL_BUILDING', label: 'Commercial Building' },
  { value: 'INDUSTRIAL_FACILITY', label: 'Industrial Facility' },
];

export const METER_TYPES = [
  { value: 'HOUSEHOLD', label: 'Individual Household Meter' },
  { value: 'MAIN_BUILDING', label: 'Main Building Meter' },
  { value: 'COMMON_AREA', label: 'Common Area Meter' },
  { value: 'INDUSTRIAL', label: 'Industrial Meter' },
];

export const TANK_TYPES = [
  { value: 'UNDERGROUND', label: 'Underground Tank' },
  { value: 'OVERHEAD', label: 'Overhead Tank' },
  { value: 'GROUND_RESERVOIR', label: 'Ground-Level Reservoir' },
  { value: 'EMERGENCY_STORAGE', label: 'Emergency Storage Tank' },
];

export const COMPLAINT_CATEGORIES = [
  { value: 'WATER_LEAKAGE', label: 'Water Leakage' },
  { value: 'PIPE_DAMAGE', label: 'Pipe Damage' },
  { value: 'LOW_WATER_PRESSURE', label: 'Low Water Pressure' },
  { value: 'TANK_OVERFLOW', label: 'Tank Overflow' },
  { value: 'WATER_CONTAMINATION', label: 'Water Contamination' },
  { value: 'METER_MALFUNCTION', label: 'Meter Malfunction' },
  { value: 'WATER_SHORTAGE', label: 'Water Shortage' },
  { value: 'OTHER', label: 'Other' },
];
