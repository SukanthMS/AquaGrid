import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Droplets,
  Home,
  LayoutDashboard,
  Receipt,
  Settings,
  ShieldAlert,
  User,
  UserCheck,
  Users,
  Waves,
  Wrench,
} from 'lucide-react';
import { ROLES } from '../utils/constants';

export const NAV_BY_ROLE = {
  [ROLES.SUPER_ADMIN]: [
    { label: 'Dashboard', to: '/super-admin', icon: LayoutDashboard, end: true },
    { label: 'Organizations', to: '/super-admin/organizations', icon: Building2 },
    { label: 'Users', to: '/super-admin/users', icon: Users },
    { label: 'Platform Activity', to: '/super-admin/activity', icon: Activity },
    { label: 'Settings', to: '/super-admin/settings', icon: Settings },
  ],

  [ROLES.ORG_ADMIN]: [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true },
    {
      id: 'community',
      label: 'Community',
      icon: Home,
      children: [
        { label: 'Buildings', to: '/admin/community?tab=buildings', matchPaths: ['/admin/buildings'] },
        { label: 'Households', to: '/admin/community?tab=households', matchPaths: ['/admin/households'] },
        { label: 'Residents', to: '/admin/community?tab=residents' },
        { label: 'Assignment Requests', to: '/admin/community?tab=requests' },
      ],
    },
    {
      id: 'water',
      label: 'Water Management',
      icon: Droplets,
      children: [
        { label: 'Water Meters', to: '/admin/meters' },
        { label: 'Meter Readings', to: '/admin/readings' },
        { label: 'Water Tanks', to: '/admin/tanks' },
        { label: 'Water Distribution', to: '/admin/distribution' },
        { label: 'Water Shortage', to: '/admin/shortages' },
        { label: 'Location Map', to: '/admin/map' },
        { label: 'Simulation Engine', to: '/admin/simulation' },
      ],
    },
    {
      id: 'maintenance',
      label: 'Complaints & Maintenance',
      icon: Wrench,
      children: [
        { label: 'Leakage Alerts', to: '/admin/alerts' },
        { label: 'Complaints', to: '/admin/complaints' },
        { label: 'Maintenance Tasks', to: '/admin/maintenance-tasks' },
        { label: 'Tanker Requests', to: '/admin/tankers' },
      ],
    },
    {
      id: 'billing',
      label: 'Billing & Payments',
      icon: Receipt,
      children: [
        { label: 'Tariffs', to: '/admin/billing?tab=tariffs' },
        { label: 'Water Bills', to: '/admin/billing?tab=bills' },
        { label: 'Payments', to: '/admin/billing?tab=payments' },
      ],
    },
    { label: 'Reports', to: '/admin/analytics', icon: BarChart3 },
    { label: 'Staff', to: '/admin/staff', icon: UserCheck },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      children: [
        { label: 'Organization Settings', to: '/admin/settings' },
        { label: 'Audit Logs', to: '/admin/audit-logs' },
        { label: 'Notifications', to: '/notifications' },
      ],
    },
  ],

  [ROLES.WATER_MANAGER]: [
    { label: 'Dashboard', to: '/manager', icon: LayoutDashboard, end: true },
    {
      id: 'supply',
      label: 'Water Supply',
      icon: Waves,
      children: [
        { label: 'Shortage Monitor', to: '/manager/shortages' },
        { label: 'Tanker Requests', to: '/manager/tankers' },
        { label: 'Operations Map', to: '/manager/map' },
      ],
    },
    { label: 'Meters & Readings', to: '/manager/readings', icon: ClipboardList },
    { label: 'Tanks', to: '/manager/tanks', icon: Waves },
    { label: 'Distribution', to: '/manager/distribution', icon: Droplets },
    { label: 'Alerts', to: '/manager/alerts', icon: ShieldAlert },
    { label: 'Reports', to: '/manager/analytics', icon: BarChart3 },
  ],

  [ROLES.MAINTENANCE_STAFF]: [
    { label: 'Dashboard', to: '/maintenance', icon: LayoutDashboard, end: true },
    { label: 'My Tasks', to: '/maintenance/tasks', icon: Wrench },
    { label: 'Complaints', to: '/maintenance/complaints', icon: ClipboardList },
    { label: 'Profile', to: '/profile', icon: User },
  ],

  [ROLES.RESIDENT]: [
    { label: 'Dashboard', to: '/resident', icon: LayoutDashboard, end: true },
    { label: 'My Household', to: '/resident/household', icon: Home },
    { label: 'My Water Usage', to: '/resident/consumption', icon: BarChart3 },
    { label: 'My Bills', to: '/resident/bills', icon: Receipt },
    { label: 'Complaints', to: '/resident/complaints', icon: Wrench },
    { label: 'Tanker Requests', to: '/resident/tankers', icon: Droplets },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'Profile', to: '/profile', icon: User },
  ],
};
