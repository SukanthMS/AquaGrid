# AquaGrid REST API Reference

Base URL: `/api`  
Response envelope:
```json
{
  "success": true,
  "message": "...",
  "data": {},
  "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 }
}
```

Authentication uses `httpOnly` cookies (`aquagrid_access_token`, `aquagrid_refresh_token`) and also supports `Authorization: Bearer <token>`.

## Endpoints Overview

- **Auth (`/api/auth`)**: `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `GET /me`, `PUT /profile`, `PUT /change-password`
- **Organizations (`/api/organizations`)**: `GET /`, `POST /`, `GET /:id`, `PUT /:id` (Super Admin); `GET /mine`, `PUT /mine` (Org members / Org Admin)
- **Users (`/api/users`)**: `GET /`, `POST /`, `PUT /:id` (Super Admin / Org Admin; org-isolated)
- **Buildings (`/api/buildings`)**: `GET /`, `POST /`, `PUT /:id`
- **Households (`/api/households`)**: `GET /`, `POST /`, `PUT /:id`
- **Water Meters (`/api/meters`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/replace`
- **Meter Readings (`/api/readings`)**: `GET /`, `POST /`, `POST /import-csv` (multipart `file` CSV)
- **Water Tanks (`/api/tanks`)**: `GET /`, `GET /:id/history`, `POST /`, `PUT /:id`, `POST /:id/adjust`
- **Water Distributions (`/api/distributions`)**: `GET /`, `POST /`, `PUT /:id/status`
- **Water Tankers (`/api/tankers`)**: `GET /`, `POST /`, `PUT /:id`
- **Shortage Monitoring (`/api/shortages`)**: `GET /`, `POST /`, `PUT /:id`
- **Consumption Analytics (`/api/consumption`)**: `GET /`
- **Leakage & Anomaly Alerts (`/api/alerts`)**: `GET /`, `POST /run-scan`, `PUT /:id`
- **Complaints (`/api/complaints`)**: `GET /`, `POST /` (multipart `photos`), `PUT /:id`, `POST /:id/comments`
- **Maintenance Tasks (`/api/maintenance`)**: `GET /tasks`, `PUT /tasks/:id` (multipart `photos`)
- **Tariffs (`/api/tariffs`)**: `GET /`, `POST /`, `PUT /:id`
- **Water Bills (`/api/bills`)**: `GET /`, `POST /generate`, `POST /mark-overdue`
- **Payments (`/api/payments`)**: `GET /`, `POST /`
- **Organization Analytics (`/api/analytics`)**: `GET /overview`
- **Reports (`/api/reports`)**: `GET /preview`, `GET /export?type=...&format=csv|pdf`
- **Notifications (`/api/notifications`)**: `GET /`, `PUT /read-all`, `PUT /:id/read`
- **Audit Logs (`/api/audit-logs`)**: `GET /`
- **Maps (`/api/maps`)**: `GET /locations`
- **Simulation Engine (`/api/simulation`)**: `GET /`, `PUT /`, `POST /tick`, `DELETE /records`
- **System (`/api/system`)**: `GET /overview`, `GET /settings`, `PUT /settings` (Super Admin)
- **Dashboard (`/api/dashboard`)**: `GET /` (Role-aware dashboard summary)
