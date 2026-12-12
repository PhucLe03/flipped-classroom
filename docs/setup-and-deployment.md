# Setup, Testing, CI/CD & Deployment Guide

This guide covers local development setup, environment configuration, database seeding, automated test scripts, and production deployment across **GitHub Pages**, **Render**, and **Vercel**.

---

## 1. Prerequisites

- **Node.js**: v20+ recommended (GitHub Actions uses Node.js 22).
- **npm**: v10+.
- **MongoDB**: Local MongoDB (`127.0.0.1:27017`) or a MongoDB Atlas URI. For quick local experiments without MongoDB installed, the backend falls back automatically to `mongodb-memory-server` when targeting localhost outside production.

---

## 2. Environment Variables

### Backend (`server/.env`)

Reference template: [`server/.env.example`](../server/.env.example)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | Express server listen port (ignored on Vercel). |
| `MONGODB_URI` | Prod: **Yes** | `mongodb://127.0.0.1:27017/flipped_classroom` | MongoDB connection string (`mongodb://` or `mongodb+srv://`). |
| `JWT_SECRET` | Prod: **Yes** | Hardcoded dev fallback | Secret key for signing/verifying JWTs. Set a strong random secret in production. |
| `PASSWORD_PEPPER` | Prod: **Yes** | Hardcoded dev fallback | Server-side pepper appended to client SHA-256 hashes before bcrypt. |
| `JWT_EXPIRES_IN` | No | *(currently unused)* | Listed in `.env.example`; `authController.ts` currently hardcodes `'7d'`. |
| `CLIENT_URL` | No | `http://localhost:3000` | Allowed primary frontend origin for CORS. |
| `NODE_ENV` | No | `development` | Set to `production` for production deployments (`RENDER` and `VERCEL` are also auto-detected). |
| `AUTO_SEED` | No | Auto (local non-prod only) | `'true'` or `'false'` to override automatic startup seeding. |
| `ALLOW_MEMORY_DB` | No | `false` | `'true'` forces in-memory MongoDB fallback (tests only). |
| `ALLOW_DESTRUCTIVE_SEED` | No | `false` | `'true'` overrides remote-DB protection on `seedData(true)` (**dangerous**). |

### Frontend (`client/.env.local`)

Reference template: [`client/.env.local.example`](../client/.env.local.example)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Prod: **Yes** | `http://localhost:5000/api` | Backend base URL (`/api` is appended automatically if omitted). |
| `NEXT_PUBLIC_BASE_PATH` | No | `''` | Optional subpath prefix (e.g., `/flipped-classroom`) used by `getAvatarUrl()`. |
| `GITHUB_PAGES` | CI only | — | Set to `'true'` during GitHub Actions build. |

---

## 3. Local Development

### Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### Run Backend & Frontend (Separate Terminals)

```bash
# Terminal 1 — Backend API on http://localhost:5000
cd server
npm run dev
```

```bash
# Terminal 2 — Next.js Frontend on http://localhost:3000
cd client
npm run dev
```

> **Note:** The root `package.json` defines `npm run dev` using `concurrently`, but `concurrently` is not listed in root `devDependencies`. Run the two packages in separate terminals unless `concurrently` is installed globally.

### Useful Scripts

| Location | Command | Effect |
| :--- | :--- | :--- |
| `server/` | `npm run dev` | Runs `tsx watch src/index.ts` (auto-reloads on file edits). |
| `server/` | `npm run build` | Cleans `dist/` and compiles TypeScript via `tsc`. |
| `server/` | `npm start` | Runs compiled `node dist/index.js`. |
| `server/` | `npm run seed` | Destructively resets & seeds local/in-memory DB (`tsx src/seeder.ts`). |
| `server/` | `npm run keep-alive` | Pings target backend `/api/health` with retry logic. |
| `server/` | `npx tsx scripts/generate-avatars.ts` | Regenerates the 32 SVG preset avatars into `client/public/avatars/`. |
| `client/` | `npm run dev` | Starts Next.js dev server on port `3000`. |
| `client/` | `npm run build` | Builds and exports static bundle into `client/out/`. |
| `client/` | `npm run lint` | Runs Next.js ESLint checks. |
| Root | `npm run build` | Runs `build:server` followed by `build:client`. |

### Health Check Verification

```bash
curl http://localhost:5000/api/health
```

---

## 4. Automated Test Scripts

The repository contains 10 standalone TypeScript test scripts executed directly with `tsx` (no Jest/Vitest runner is configured):

### Backend Tests (`server/`)

| Script | DB Mode | What It Verifies |
| :--- | :--- | :--- |
| `test-phase1.ts` | Uses `connectDB()` | Super Admin existence, 2-layer SHA-256 + bcrypt/pepper auth, admin Gmail user creation. |
| `test-phase2.ts` | Uses `connectDB()` + `seedData(true)` | 2-tier comment schema & thread grouping *(requires local/memory DB due to destructive seed guard)*. |
| `test-phase3.ts` | Uses `connectDB()` | End-to-end verification across Phase 1–3 auth, materials, comments, and crypto helpers. |
| `test-profile.ts` | Uses `connectDB()` | Avatar preset whitelist (`normalizeAvatarId`, `isValidAvatar`) and profile update persistence. |
| `test-change-password.ts` | Uses `connectDB()` | Current password check, reuse rejection, and 2-layer re-hashing on password change. |
| `test-comments.ts` | `ALLOW_MEMORY_DB=true` + HTTP server | Live HTTP tests for root comments, level-2 flattening, and author-only soft deletion (`npm run test:comments`). |
| `test-admin-edit-user.ts` | `ALLOW_MEMORY_DB=true` + HTTP server | Live HTTP tests for `PUT /api/admin/users/:id` and Super Admin lock/demote guards (`npm run test:admin-edit`). |
| `test-admin-users-tabs-pagination.ts` | `ALLOW_MEMORY_DB=true` + HTTP server | Live HTTP tests for role sub-tabs (`student`/`teacher`/`admin`), pagination bounds, and ellipsis math. |
| `test-keep-alive.ts` | Local HTTP server (port `5099`) | `normalizeHealthUrl()` and `runKeepAlive()` retry/timeout behavior against `/api/health`. |

### Frontend Tests (`client/`)

| Script | What It Verifies |
| :--- | :--- |
| `test-avatar-resolution.ts` | Verifies all 32 SVG files exist in `client/public/avatars/`, `cleanAvatarId()`, and `getAvatarUrl()` across root and subpath deployments. |

### Running Tests

```bash
# Packaged npm scripts (safe in-memory DB)
cd server
npm run test:comments
npm run test:admin-edit

# Other standalone scripts
npx tsx test-admin-users-tabs-pagination.ts
npx tsx test-keep-alive.ts

# Frontend avatar asset test (from client/ using server's tsx or npx)
cd ../client
npx tsx test-avatar-resolution.ts
```

---

## 5. CI/CD & Production Deployment

### 5.1 Frontend → GitHub Pages ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml))

Triggered on pushes/PRs to `main` or `master`, and manually via `workflow_dispatch`:
1. Runs `npm ci` and `npm run build` in `./client` with Node.js 22 and `NEXT_PUBLIC_API_URL` from GitHub repository secrets/variables.
2. Copies `client/public/avatars/*` into `client/out/avatars/`, touches `client/out/.nojekyll`, and fails the build if 0 SVG files are present.
3. On non-PR builds targeting `main`/`master`, uploads `./client/out` and deploys via `actions/deploy-pages@v4`.

**Required GitHub Environment Variables / Secrets (`github-pages` environment):**
- `NEXT_PUBLIC_API_URL`: Production backend URL (e.g., `https://flipped-classroom.onrender.com/api`).
- `NEXT_PUBLIC_BASE_PATH` *(optional)*: Leave empty for a custom domain; set to `/<repo-name>` if serving from a GitHub Pages subpath.

### 5.2 Backend → Render (Primary) + Keep-Alive

1. Configure Render Web Service with root directory `server/`:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variables**: `MONGODB_URI`, `JWT_SECRET`, `PASSWORD_PEPPER`, `CLIENT_URL`, `NODE_ENV=production`.
2. **Preventing Free-Tier Sleep**:
   - Primary scheduled pings are configured externally on **cron-job.org** hitting `https://flipped-classroom.onrender.com/api/health` every **10 minutes** (GitHub Actions cron was disabled due to 15–45+ minute runner queue delays).
   - [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml) remains available for manual `workflow_dispatch` wakeups using [`server/scripts/keep-alive.ts`](../server/scripts/keep-alive.ts) (3 retries, 60s timeout per attempt for cold starts).

### 5.3 Backend → Vercel Serverless (Alternative)

- [`server/vercel.json`](../server/vercel.json) rewrites `/(.*)` to [`server/api/index.ts`](../server/api/index.ts), which exports the Express `app` without calling `app.listen()`.
- Because `startServer()` is skipped when `VERCEL` is set, ensure the MongoDB database already has the Super Admin user (and initial categories) bootstrapped before switching traffic to Vercel.
