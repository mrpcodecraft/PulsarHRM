# PulseHR

Multi-tenant Human Resource Management application built with Node.js, Express, MySQL / MariaDB, React, Material UI, and TypeScript.

## Stack

- Backend: Node.js, Express, MySQL / MariaDB (`mysql2`), Zod, JSON Web Tokens (`jsonwebtoken`)
- Frontend: React 18, Material UI v6, React Router, Vite, TypeScript

## Modules

### Authentication & Sessions (`/api/auth`)
- `POST /signup`: Registers a user (password hashed with `crypto.scrypt`) and optionally creates an initial organization with `owner` role.
- `POST /login`: Authenticates credentials, returns an access token, and sets an `HttpOnly` refresh token cookie.
- `POST /refresh`: Rotates refresh tokens and revokes the user's token family if a previously rotated token is reused.
- `POST /logout`: Revokes the active refresh token and clears the cookie.
- `GET /me`, `PATCH /me`, `POST /change-password`: Current user profile and password management.

### Organizations (`/api/organizations`)
- `GET /`: Lists active organizations the signed-in user belongs to.
- `POST /`: Creates a new organization and assigns the creator as `owner`.
- `GET /:orgId`, `PATCH /:orgId`: Reads or updates organization metadata (`owner` / `admin`).
- `POST /:orgId/switch`: Issues an access token scoped to the selected organization.

### Organization Users (`/api/users`)
- Tenant-scoped via `X-Organization-Id` (or the token's `activeOrganizationId`), verified against `organization_members`.
- `GET /`: Paginated directory listing with search and role/status filters.
- `GET /:userId`, `POST /`, `PATCH /:userId`, `DELETE /:userId`: Member CRUD with role hierarchy checks (`owner`, `admin`, `hr_manager`) and last-owner protection.

## Database Setup

The backend reads `DB_URL`, `DB_USER`, and `DB_PASSWORD` from `backend/.env` (defaulting to MySQL/MariaDB at `mysql://127.0.0.1:3306/hrm_db`).

### MySQL / MariaDB (e.g., XAMPP on Windows or local MySQL)
1. Start MySQL / MariaDB on port `3306`.
2. Create the database using `backend/src/db/init.mysql.sql` (or directly via CLI):
   ```powershell
   & "C:\xampp\mysql\bin\mysql.exe" -h 127.0.0.1 -u root -e "CREATE DATABASE IF NOT EXISTS hrm_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```
3. Copy `backend/.env.example` to `backend/.env` and set:
   ```env
   DB_URL=mysql://127.0.0.1:3306/hrm_db
   DB_USER=root
   DB_PASSWORD=
   ```
4. Install dependencies, run migrations, and seed demo data:
   ```bash
   npm install
   npm run migrate
   npm run seed
   ```

## Database Migrations & Seed Data

- `npm run migrate` applies pending SQL migrations in `backend/src/db/migrations/mysql/`.
- `npm run seed` runs migrations and idempotently inserts demo organizations (`Acme Technologies`, `Northstar Health`) and sample users.
- `./scripts/seed.sh` runs both migration and seeding in one command.
- Demo login after seeding: `alice@acme.io` / `Password123!` (belongs to both organizations).

## Running Locally

Run database migrations and launch both the API (`http://localhost:4000`) and Vite frontend (`http://localhost:5173`):

```bash
./start.sh
```

Pass `--seed` to also load demo data on startup:

```bash
./start.sh --seed
```

Or run via npm directly:

```bash
npm run dev
```

## Verification

Run typechecks, builds, and tests for both backend and frontend in a single command:

```bash
./test.sh
```

Or via npm:

```bash
npm run typecheck
npm run build
npm run test
```
