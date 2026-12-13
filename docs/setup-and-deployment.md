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
| `APP_ENV` | No | `development` | Logical environment name reported by `GET /api/health` (`production` on `flipped-classroom`, `dev` on `flipped-classroom-dev`). |
| `AUTO_SEED` | No | Auto (local non-prod only) | `'true'` or `'false'` to override automatic startup seeding. |
| `ALLOW_MEMORY_DB` | No | `false` | `'true'` forces in-memory MongoDB fallback (tests only). |
| `ALLOW_DESTRUCTIVE_SEED` | No | `false` | `'true'` overrides remote-DB protection on `seedData(true)` (**dangerous**). |
| `APP_URL` | Prod/Dev: **Yes** | `CLIENT_URL` or `http://localhost:3000` | Frontend URL used in welcome email links (e.g., `https://flippedclassroom.site` on prod, `https://flippedclassroom.site/dev` on dev). |
| `EMAIL_PROVIDER` | No | `console` | `'resend'` (HTTPS port 443, recommended for Render), `'smtp'` (local/VPS only), or `'console'` (local dev/tests). |
| `RESEND_API_KEY` | When `resend` | — | Resend API key (`re_...`) from [resend.com](https://resend.com). |
| `EMAIL_FROM` | When `resend` | `SMTP_USER` | Verified sender address on your domain (e.g., `noreply@flippedclassroom.site`). |
| `EMAIL_FROM_NAME` | No | `Học Liệu Số - Flipped Classroom` | Sender display name in welcome emails. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | When `smtp` | `smtp.gmail.com` / `465` / `true` | Optional SMTP settings (note: Render Free Tier blocks outbound SMTP ports 25/465/587). |

### Frontend (`client/.env.local`)

Reference template: [`client/.env.local.example`](../client/.env.local.example)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Prod: **Yes** | `http://localhost:5000/api` | Backend base URL (`/api` is appended automatically if omitted). |
| `NEXT_PUBLIC_BASE_PATH` | No | `''` | Subpath prefix (`''` for production custom domain, `'/dev'` for Developer Mode). |
| `NEXT_PUBLIC_APP_ENV` | No | `'production'` | Set `'dev'` to enable Developer Mode (`fc_dev_*` storage namespace, `DevBanner`, `noindex` metadata). |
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
| `test-admin-welcome-email.ts` | `ALLOW_MEMORY_DB=true` + `EMAIL_PROVIDER=console` | Live HTTP tests for auto/manual password creation, HTML escaping, welcome email login, failure fallback, and `POST /api/admin/users/:id/resend-welcome` (`npm run test:welcome-email`). |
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

Triggered on pushes/PRs to `master`, `main`, or `dev`, and manually via `workflow_dispatch`:
- **Pull Requests (`pr-check`)**: Runs a static export typecheck/build against the PR target (`production` + `''` or `dev` + `'/dev'`) and verifies avatar SVGs without deploying.
- **Push / Manual Dispatch (`build` + `deploy`)**:
  1. Checks out `master` and builds Production (`NEXT_PUBLIC_APP_ENV='production'`, `NEXT_PUBLIC_BASE_PATH=''`, `NEXT_PUBLIC_API_URL`) into `./pages-dist/` (including `robots.txt` blocking `/dev/` and 32 avatar SVGs).
  2. If remote branch `dev` exists, checks out `dev` and builds Developer Mode (`NEXT_PUBLIC_APP_ENV='dev'`, `NEXT_PUBLIC_BASE_PATH='/dev'`, `NEXT_PUBLIC_DEV_API_URL`) into `./pages-dist/dev/`.
  3. Uploads the combined `./pages-dist/` artifact and deploys to GitHub Pages via `actions/deploy-pages@v4`.

**Required GitHub Environment Settings (`Settings → Environments → github-pages`):**
- **Deployment branches and tags**: Allow **both `master` and `dev`** (GitHub defaults `github-pages` to the default branch only, which rejects `dev` pushes with `Branch "dev" is not allowed to deploy to github-pages due to environment protection rules`).
- `NEXT_PUBLIC_API_URL`: Production backend URL (e.g., `https://flipped-classroom.onrender.com/api`).
- `NEXT_PUBLIC_DEV_API_URL`: Developer Mode backend URL (e.g., `https://flipped-classroom-dev.onrender.com/api`).

### 5.2 Backend → Render (`flipped-classroom` + `flipped-classroom-dev`)

1. **Production Service (`flipped-classroom`)**: tracks `master`, root directory `server/`, `NODE_ENV=production`, `APP_ENV=production`, `MONGODB_URI` → `flipped_classroom`.
2. **Developer Mode Service (`flipped-classroom-dev`)**: tracks `dev`, root directory `server/`, `NODE_ENV=production`, `APP_ENV=dev`, `MONGODB_URI` → `flipped_classroom_dev` (isolated DB on same Atlas cluster), separate `JWT_SECRET` & `PASSWORD_PEPPER`, `CLIENT_URL=https://<your-custom-domain>`.
3. Build Command: `npm install --include=dev && npm run build` *(required when `NODE_ENV=production` is set, since `rimraf`, `typescript`, and `@types/*` are in `devDependencies`)* | Start Command: `npm start`.

### 5.3 Backend → Vercel Serverless (Alternative)

- [`server/vercel.json`](../server/vercel.json) rewrites `/(.*)` to [`server/api/index.ts`](../server/api/index.ts), which exports the Express `app` without calling `app.listen()`.
- Because `startServer()` is skipped when `VERCEL` is set, ensure the MongoDB database already has the Super Admin user (and initial categories) bootstrapped before switching traffic to Vercel.
