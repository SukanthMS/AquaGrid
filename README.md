# AquaGrid – Intelligent Water Resource & Distribution Management Platform

AquaGrid is a multi-tenant MERN SaaS platform for residential apartments, gated communities, educational campuses, commercial towers, and industrial facilities to monitor water consumption, manage storage tanks and water distribution, detect consumption anomalies, manage leakage complaints and water tankers, and automate household water billing.

## Technology Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React, React Hook Form, Zod, Leaflet & OpenStreetMap (`react-leaflet`)
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, JWT (httpOnly cookies + Bearer support), bcryptjs, Socket.IO, Multer, PapaParse, PDFKit, Helmet, Express Rate Limit

## Project Structure

```text
aquagrid/
├── client/                 # React + Vite + Tailwind frontend
│   ├── src/
│   │   ├── components/     # Reusable design system & layouts
│   │   ├── contexts/       # Auth, Socket.IO, Theme & Toast contexts
│   │   ├── pages/          # Role-based dashboards & module pages
│   │   ├── routes/         # ProtectedRoute & role navigation config
│   │   ├── services/       # Axios client with automatic session refresh
│   │   └── utils/          # Constants & formatters
├── server/                 # Express + Mongoose backend
│   ├── config/             # Environment, MongoDB connection & constants
│   ├── controllers/        # Route handlers for all modules
│   ├── middleware/         # Auth, RBAC, org isolation, validation & uploads
│   ├── models/             # 20 Mongoose schemas with compound indexes
│   ├── routes/             # Modular REST API routers
│   ├── seed/               # Safe demo seed script (GVRC)
│   ├── services/           # Reading validation, tank atomic updates, anomalies, simulation, notifications, audit
│   ├── sockets/            # Authenticated Socket.IO server
│   ├── tests/              # Node test runner + Supertest integration suite
│   ├── uploads/            # Complaint & maintenance image uploads
│   └── validators/         # Zod request schemas
├── docs/                   # API & Deployment documentation
├── .env.example            # Environment variable template
└── package.json            # Root scripts (`npm run dev`, `npm test`, `npm run seed`)
```

## Setup & Installation

### 1. Prerequisites
- Node.js 20+ (tested on Node v24.18.0)
- MongoDB Server running locally on `127.0.0.1:27017` (or a MongoDB Atlas URI)

### 2. Environment Configuration
Copy `.env.example` to `.env` at the repository root and update secrets for your environment:
```bash
cp .env.example .env
```

### 3. Install Dependencies
```bash
npm install
npm --prefix server install
npm --prefix client install
```

### 4. Seed Demo Data (Optional)
Seeds **Green Valley Residential Community (`GVRC`)** with 3 buildings, 5 floors/building, 30 households, 34 meters, historical readings, tanks, distributions, complaints, bills, and notifications. All seeded records are flagged `isDemoData: true` and never overwrite existing production records.

```bash
npm run seed          # Seeds demo data if GVRC does not exist
npm run seed:reset    # Removes only isDemoData=true records and re-seeds
```

**Demo Credentials (password for all demo accounts: `AquaGrid@123`):**
- Super Admin: `superadmin@aquagrid.demo`
- Organization Admin: `orgadmin@greenvalley.demo`
- Water Manager: `watermanager@greenvalley.demo`
- Maintenance Staff: `maintenance@greenvalley.demo`
- Resident (Unit CDR-101): `resident@greenvalley.demo`
- Resident Self-Registration Organization Code: `GVRC`

### 5. Run in Development
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`

### 6. Run Backend Tests & Production Frontend Build
```bash
npm test
npm run build
```

## Additional Documentation
- [API Reference](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
