# EventPass — Full-Stack Event Ticket Booking System

> **Live Demo:** [https://event-ticket-booking-kappa.vercel.app/](https://event-ticket-booking-kappa.vercel.app/)

A production-style, concurrency-safe **Event Ticket Booking System** built with a **Modular Monolith** architecture using **Node.js, Express, TypeScript, Prisma ORM, Neon PostgreSQL, Upstash Redis, Socket.IO, and React + Tailwind CSS**.

Developed using **strict Test-Driven Development (RED → GREEN → REFACTOR)** with real PostgreSQL integration and concurrency tests.

---

## Screenshots

### Authentication
| Sign In | Create Account |
| --- | --- |
| ![Sign In](docs/screenshots/screenshot-01.png) | ![Create Account](docs/screenshots/screenshot-02.png) |

### Customer Experience
| Upcoming Events & Search Filters | Interactive Live Seat Map & Quick Book |
| --- | --- |
| ![Upcoming Events](docs/screenshots/screenshot-03.png) | ![Live Seat Map](docs/screenshots/screenshot-04.png) |

| My Bookings & Reservations |
| --- |
| ![My Bookings](docs/screenshots/screenshot-05.png) |

### Admin & Management Console
| Overview & Revenue Reports | Events & Seats Management |
| --- | --- |
| ![Admin Overview](docs/screenshots/screenshot-06.png) | ![Admin Events & Seats](docs/screenshots/screenshot-07.png) |

| All Bookings Inspection | Users & Role Management |
| --- | --- |
| ![Admin Bookings](docs/screenshots/screenshot-08.png) | ![Admin Users](docs/screenshots/screenshot-09.png) |

| Create New Event Modal |
| --- |
| ![Create New Event](docs/screenshots/screenshot-10.png) |

---

## Main Features

### Customer Features
- **Authentication & Security**: User registration, login, JWT access tokens + rotating hashed refresh tokens, logout revocation.
- **Event Discovery**: Browse upcoming events, search by name/venue, filter by category, date range, and price range, with server-side pagination and sorting.
- **Interactive Live Seat Map**: Categorized seating (`VIP`, `PREMIUM`, `STANDARD`) with color-coded availability (**Green** Available, **Blue** Selected, **Yellow** Temporarily Held, **Red** Booked, **Grey** Unavailable) and real-time **Socket.IO** updates.
- **5-Minute Temporary Seat Holds**: Atomic PostgreSQL seat locking with a live countdown timer and automatic lazy + scheduled expiration cleanup.
- **Checkout & Payment Verification**: Razorpay Test Mode / local HMAC-SHA256 signature verification, idempotent confirmation, failure seat-release, and expired-hold refund handling.
- **Printable QR E-Tickets & My Bookings**: Unique `TKT-...` tickets with scannable QR codes, `Upcoming` / `Completed` / `Cancelled` tabs, and transactional cancellation with automatic inventory restoration.

### Admin & Super Admin Features
- **Event & Seat Layout Management**: Create, update, soft-archive/delete events, add seat inventory, and configure custom seat rows/categories/prices.
- **Admin Dashboard & Reports**: Total revenue, confirmed bookings, seat occupancy reports, and searchable/filterable booking management.
- **Super Admin Console**: Manage user/admin roles (`USER` ↔ `ADMIN`) with immutable `audit_logs` tracking.

---

## Technology Stack

- **Backend**: Node.js 24, Express 4, TypeScript, Prisma ORM 6, Neon PostgreSQL (pooled + unpooled connections), Upstash Redis REST (`@upstash/redis`) with `ioredis` fallback, Socket.IO 4, Zod, JWT (`jsonwebtoken`), `bcryptjs`, `express-rate-limit`, `helmet`, Swagger/OpenAPI 3.0.
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, `socket.io-client`, `qrcode.react`.
- **Testing**: Vitest, Supertest, real PostgreSQL test database, React Testing Library, MSW (Mock Service Worker).
- **Infrastructure & Deployment**: Vercel (Frontend), Neon (Serverless Postgres), Upstash (Serverless Redis REST), Docker, Docker Compose, Postman Collection v2.1.

---

## System Architecture

```text
Client (React + TypeScript + Tailwind + Socket.IO Client)
  │
  ▼
Express REST API + Socket.IO Server (backend/src/app.ts, server.ts)
  │
  ▼
Middleware Layer (Helmet, CORS, Request Logger, Rate Limiter, Zod Validation, Auth, Authz, Error Handler)
  │
  ▼
Modular Services (Auth, Events, Inventory, Seats, Bookings, Payments, Admin, Audit)
  │
  ├──► Neon PostgreSQL (Authoritative Source of Truth & Atomic Transactions)
  └──► Upstash Redis REST (Non-authoritative Read Cache with Safe PostgreSQL Fallback)
```

### Scalability Design Note (50,000 Seats / 500,000 Users)
- **PostgreSQL as Source of Truth**: Conditional row-level updates (`WHERE available_seats >= :qty` and `WHERE status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= NOW())`) guarantee zero overselling under race conditions.
- **Redis Caching & Invalidations**: Read-heavy event listings and details are cached with TTL and invalidated on mutations; Redis failures degrade safely to PostgreSQL.
- **External I/O Outside Transactions**: Payment signature verification runs outside database transactions to avoid holding row locks during external network calls.
- **Indexed Queries & Connection Pooling**: Composite indexes on `(event_id, status)`, `hold_expires_at`, `starts_at`, `category`, `venue`, and `ticket_price` keep lookups fast.
- **Rate Limiting & Horizontal Scaling**: Auth and API rate limiters protect against spikes; Socket.IO room broadcasts (`event:<id>`) can scale horizontally via a Redis adapter.
- **Scheduled + Lazy Expiration**: Both lazy expiration checks on read/hold and a 30-second background sweep release abandoned 5-minute holds promptly.

---

## Database Architecture

Managed by Prisma (`backend/prisma/schema.prisma`) with SQL `CHECK` constraints in migrations:
- `users` (`id`, `name`, `email`, `password_hash`, `role`: `USER` | `ADMIN` | `SUPER_ADMIN`)
- `refresh_tokens` (`id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`)
- `events` (`id`, `event_code`, `name`, `description`, `venue`, `category`, `starts_at`, `ends_at`, `ticket_price`, `total_seats`, `available_seats`, `status`)
- `seats` (`id`, `event_id`, `row_label`, `seat_number`, `category`, `price`, `status`, `held_by`, `hold_token`, `hold_expires_at`, `booking_id`)
- `bookings` (`id`, `booking_reference`, `user_id`, `event_id`, `ticket_quantity`, `unit_price_at_booking`, `total_price`, `status`)
- `payments` (`id`, `booking_id`, `user_id`, `provider_order_id`, `provider_payment_id`, `amount`, `status`)
- `tickets` (`id`, `ticket_code`, `booking_id`, `event_id`, `seat_id`, `user_id`, `seat_number`, `category`, `qr_payload`)
- `idempotency_keys` (`user_id`, `operation`, `idempotency_key`, `request_hash`, `response_status`, `response_body`)
- `audit_logs` (`id`, `actor_id`, `action`, `target_type`, `target_id`, `metadata`)

---

## API Endpoints

Interactive OpenAPI/Swagger UI is available at `http://localhost:4000/api-docs` (and `GET /api-docs.json`), and a ready-to-import Postman collection is at [docs/postman_collection.json](docs/postman_collection.json).

- **Health**: `GET /health`
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`
- **Events & Search**: `GET /api/events`, `GET /api/events/search`, `GET /api/events/:id`, `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`
- **Inventory & Seats**: `POST /api/events/:id/add-seats`, `GET /api/events/:id/seats`, `POST /api/events/:id/seats/configure`
- **Bookings & Holds**: `POST /api/events/:id/book` (supports `Idempotency-Key`), `POST /api/bookings/hold`, `POST /api/bookings/release`, `GET /api/bookings/me`, `GET /api/bookings/:id`, `POST /api/bookings/:id/cancel`
- **Payments**: `POST /api/payments/create-order`, `POST /api/payments/verify`, `POST /api/payments/webhook`
- **Admin & Super Admin**: `GET /api/admin/dashboard`, `GET /api/admin/bookings`, `GET /api/admin/reports`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/audit-logs`

---

## Setup & Installation

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.

Backend (`backend/.env` or Neon-pulled root `.env.local`):
```env
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:5173

# Neon PostgreSQL (pooled for app queries, unpooled/direct for Prisma migrations)
DATABASE_URL=postgresql://user:password@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require
DATABASE_URL_UNPOOLED=postgresql://user:password@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require

# Upstash Redis REST (or local REDIS_URL)
UPSTASH_REDIS_REST_URL=https://your-instance.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-rest-token
REDIS_ENABLED=true

JWT_SECRET=replace-with-a-strong-random-secret-at-least-32-chars
JWT_EXPIRES_IN=1h
JWT_REFRESH_SECRET=replace-with-another-strong-random-secret-at-least-32-chars
JWT_REFRESH_EXPIRES_IN=7d
```

### 2. Docker Setup (Optional Local PostgreSQL & Redis)
```bash
docker compose up -d
```

### 3. Build & Run (Root or Per-Package)
From the repository root:
```bash
npm run build   # Builds both backend and frontend
npm start       # Starts the compiled backend server
```

### 3. Local Backend Setup
```bash
cd backend
npm install
npx prisma migrate deploy
npx tsx prisma/seed.ts
npm run dev
```

Default seeded accounts (`backend/prisma/seed.ts`):
- **Admin**: `admin@eventbooking.local` / `AdminPassword123`
- **User**: `user@eventbooking.local` / `UserPassword123`

### 4. Local Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Test Execution

### Backend (Vitest + Supertest + PostgreSQL)
```bash
cd backend
npm test
npm run test:coverage
npm run typecheck
npm run lint
```
Latest observed results (see [docs/backend-test-report.md](docs/backend-test-report.md)):
- **22 test files / 106 tests passed (0 failed, 0 skipped)**
- **88.86% statement coverage, 94.11% function coverage**

### Frontend (Vitest + React Testing Library + MSW)
```bash
cd frontend
npm test
npm run typecheck
npm run build
```
Latest observed results:
- **1 test file / 5 tests passed (0 failed, 0 skipped)**

---

## Known Limitations & Future Improvements
- **Local Redis Optionality**: `REDIS_ENABLED=false` safely bypasses Redis in local environments without Docker/Redis; enabling Redis in production activates read caching.
- **Razorpay Test Mode**: Uses HMAC-SHA256 verification compatible with Razorpay Test Mode; production deployment should configure live `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` and webhook secrets.
- **Future Improvements**: Email/SMS ticket notifications via BullMQ worker queues, Socket.IO Redis adapter for multi-node deployments, and k6 load-testing scripts.

---

## My AI Usage
- **AI Assistant Used**: Antigravity (backed by Claude) was used as an engineering pair-programmer throughout the project.
- **Tasks Assisted**: Architecture planning, Prisma schema & migration authoring, strict TDD test-case generation (unit, integration, and PostgreSQL concurrency races), Express module implementation, Swagger/Postman documentation, and React + Tailwind UI implementation.
- **TDD Workflow**: For every backend module, failing tests were written and verified in the RED phase and committed before writing implementation code (GREEN) and refactoring.
- **Verification & Engineering Decisions**: All AI-generated code was verified against real PostgreSQL 17 transactions, ESLint, Prettier, TypeScript `tsc --noEmit`, and Vitest coverage runs. Key architectural decisions—such as keeping PostgreSQL conditional updates as the single source of truth for inventory/seat locks, running external payment signature verification outside DB transactions, and enforcing ownership checks even against admins on cancellations—were explicitly designed and validated through concurrency tests.
