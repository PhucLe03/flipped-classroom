# Implementation Plan: Developer Mode (`<base_url>/dev/`)

Set up a parallel **Developer / Staging Mode** at `https://<custom-domain>/dev/` backed by a dedicated Render service (`flipped-classroom-dev`) and isolated MongoDB database (`flipped_classroom_dev`). Production users continue using `https://<custom-domain>/` (`master` branch) unaffected while new features are deployed and tested live on the `dev` branch.

---

## Confirmed Configuration

| Setting | Production (`master`) | Developer Mode (`dev`) |
| :--- | :--- | :--- |
| **Frontend URL** | `https://<custom-domain>/` | `https://<custom-domain>/dev/` |
| **`NEXT_PUBLIC_BASE_PATH`** | `""` | `"/dev"` |
| **`NEXT_PUBLIC_APP_ENV`** | `"production"` | `"dev"` |
| **Backend Render Service** | `flipped-classroom` (`https://flipped-classroom.onrender.com`) | `flipped-classroom-dev` (`https://flipped-classroom-dev.onrender.com`) |
| **MongoDB Database** | `flipped_classroom` | `flipped_classroom_dev` *(same Atlas cluster, isolated DB)* |
| **`localStorage` Keys** | `fc_token`, `fc_user` | `fc_dev_token`, `fc_dev_user` |

*(Keep-alive is managed externally outside this repository; `keep-alive.yml` is left unchanged.)*

---

## Architecture & Deployment Flow

```mermaid
flowchart TB
    subgraph Git["Git Branches"]
        Master["master branch (Production)"]
        Dev["dev branch (Developer Mode)"]
    end

    subgraph GH["GitHub Actions (ci.yml)"]
        BuildProd["Build master -> BASE_PATH='' -> pages-dist/"]
        BuildDev["Build dev -> BASE_PATH='/dev' -> pages-dist/dev/"]
        Pages["GitHub Pages (Custom Domain)"]
        BuildProd --> Pages
        BuildDev --> Pages
    end

    subgraph Render["Render Web Services"]
        ApiProd["flipped-classroom (master)"]
        ApiDev["flipped-classroom-dev (dev)"]
    end

    subgraph Atlas["MongoDB Atlas Cluster"]
        DbProd["DB: flipped_classroom"]
        DbDev["DB: flipped_classroom_dev"]
    end

    Master --> BuildProd
    Dev --> BuildDev
    Master --> ApiProd --> DbProd
    Dev --> ApiDev --> DbDev
    Pages -- "https://<domain>/ (fc_token)" --> ApiProd
    Pages -- "https://<domain>/dev/ (fc_dev_token)" --> ApiDev
```

---

## Proposed Changes

### 1. Frontend Environment, `basePath` & Session Isolation (`client/`)

#### Modify [`client/next.config.mjs`](../client/next.config.mjs)
- Normalize `NEXT_PUBLIC_BASE_PATH` (strip trailing slashes, ensure leading `/` when non-empty) and enable `basePath: basePath || undefined`.
- Omit `assetPrefix` so Next.js 14 static export resolves `/_next/static/*` cleanly under `basePath` without double-slash bugs.

#### New `client/src/lib/env.ts`
- Centralize environment constants:
  - `APP_ENV`: `'dev' | 'production'` (from `NEXT_PUBLIC_APP_ENV`)
  - `IS_DEV_MODE`: `boolean`
  - `BASE_PATH`: normalized `NEXT_PUBLIC_BASE_PATH` (`''` or `'/dev'`)
  - `AUTH_TOKEN_KEY`: `'fc_dev_token'` in dev, `'fc_token'` in prod *(prevents same-origin `localStorage` collision between `/` and `/dev/`)*
  - `AUTH_USER_KEY`: `'fc_dev_user'` in dev, `'fc_user'` in prod
  - `withBasePath(path: string)`: prefixes non-Next-Link paths (e.g., `window.location.href`).

#### Modify [`client/src/context/AuthContext.tsx`](../client/src/context/AuthContext.tsx)
- Replace hardcoded `'fc_token'` and `'fc_user'` with `AUTH_TOKEN_KEY` and `AUTH_USER_KEY`.
- Update `logout()` to redirect to `withBasePath('/dang-nhap')` so logging out in `/dev/` stays inside `/dev/dang-nhap/`.

#### Modify [`client/src/lib/api.ts`](../client/src/lib/api.ts)
- Replace hardcoded `'fc_token'` and `'fc_user'` with `AUTH_TOKEN_KEY` and `AUTH_USER_KEY`.
- Update the 401 path check to match `/dang-nhap` and `/dang-ky` regardless of `basePath` or trailing slash (`/\/dang-(nhap|ky)\/?$/`).

#### Modify [`client/src/components/materials/DiscussionSection.tsx`](../client/src/components/materials/DiscussionSection.tsx)
- Replace raw `<a href="/dang-nhap">` links with Next.js `<Link href="/dang-nhap">` so `basePath` is respected.

#### Modify [`client/src/app/(auth)/dang-nhap/page.tsx`](../client/src/app/%28auth%29/dang-nhap/page.tsx)
- Validate `redirectPath` to allow only relative internal paths (`/^\/(?!\/)/`) and strip any accidental duplicate `BASE_PATH` prefix before calling `router.push()`.

#### Modify [`client/src/lib/avatars.ts`](../client/src/lib/avatars.ts) & [`client/src/components/user/UserAvatar.tsx`](../client/src/components/user/UserAvatar.tsx)
- Tighten the subpath check in `avatars.ts` to `pathname === basePath || pathname.startsWith(`${basePath}/`)`.
- Keep error fallback handling in `UserAvatar.tsx` and [`client/src/app/(protected)/tai-khoan/page.tsx`](../client/src/app/%28protected%29/tai-khoan/page.tsx) compatible with `/dev/avatars/`.

#### New `client/src/components/layout/DevBanner.tsx` & Modify [`client/src/app/layout.tsx`](../client/src/app/layout.tsx)
- Render `<DevBanner />` at the top of `RootLayout` **only when `IS_DEV_MODE === true`**, showing `DEV MODE (/dev)` and the active backend hostname.
- In `layout.tsx` `metadata`, prefix `title` with `[DEV] ` and set `robots: { index: false, follow: false }` when `IS_DEV_MODE === true`.

#### New `client/public/robots.txt`
```text
User-agent: *
Disallow: /dev/
```

#### Modify [`client/.env.local.example`](../client/.env.local.example)
- Document `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BASE_PATH`, and `NEXT_PUBLIC_APP_ENV`.

---

### 2. Backend Health & Environment Visibility (`server/`)

#### Modify [`server/src/index.ts`](../server/src/index.ts)
- Include `environment: process.env.APP_ENV || process.env.NODE_ENV || 'development'` in `GET /api/health`.

#### Modify [`server/.env.example`](../server/.env.example)
- Document `APP_ENV=development` (`production` on `flipped-classroom`, `dev` on `flipped-classroom-dev`).

---

### 3. CI/CD Dual-Environment Deployment (`.github/workflows/`)

#### Modify [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)
- Trigger on `push` and `pull_request` for `[ master, main, dev ]` + `workflow_dispatch`.
- **On `pull_request`**: build only the PR head branch to verify compilation without deploying.
- **On `push` (`master`/`main`/`dev`) or `workflow_dispatch`**:
  1. Checkout `master` into `./prod-src`, build `client/` with `NEXT_PUBLIC_APP_ENV='production'`, `NEXT_PUBLIC_BASE_PATH=''`, `NEXT_PUBLIC_API_URL`, and copy `out/` into `./pages-dist/`.
  2. If `origin/dev` branch exists, checkout `dev` into `./dev-src`, build `client/` with `NEXT_PUBLIC_APP_ENV='dev'`, `NEXT_PUBLIC_BASE_PATH='/dev'`, `NEXT_PUBLIC_DEV_API_URL`, verify 32 SVGs in `out/avatars/`, and copy `out/` into `./pages-dist/dev/`.
  3. Upload `./pages-dist` via `actions/upload-pages-artifact@v3` and deploy via `actions/deploy-pages@v4`.

#### Keep [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml) Unchanged
- Keep-alive is managed externally outside this plan.

---

### 4. One-Time Manual Cloud Setup (After Merging to `master` & Creating `dev`)

1. **Create `dev` branch**: `git checkout -b dev && git push -u origin dev` (after merging Developer Mode into `master`).
2. **Render Dashboard — Create `flipped-classroom-dev` Web Service**:
   - **Branch**: `dev`, **Root Directory**: `server`
   - **Build Command**: `npm install --include=dev && npm run build` *(needed when `NODE_ENV=production` is set so `rimraf` and `tsc` install)* | **Start Command**: `npm start`
   - **Environment Variables**: `NODE_ENV=production`, `APP_ENV=dev`, `MONGODB_URI=.../flipped_classroom_dev`, unique `JWT_SECRET` & `PASSWORD_PEPPER`, `CLIENT_URL=https://<your-custom-domain>`, `AUTO_SEED=true` *(first boot only)*.
   - Do **not** register `flipped-classroom-dev` in `cron-job.org`.
3. **GitHub Repository Settings → Environments → `github-pages`**:
   - **Deployment branches and tags**: Add branch rule for **`dev`** alongside **`master`** so pushes to `dev` are permitted to deploy.
   - Keep `NEXT_PUBLIC_API_URL` = `https://flipped-classroom.onrender.com/api`
   - Add `NEXT_PUBLIC_DEV_API_URL` = `https://flipped-classroom-dev.onrender.com/api`

---

## Verification Plan

### Automated & Local Build Checks
1. **Production static build** (`NEXT_PUBLIC_BASE_PATH=""`, `NEXT_PUBLIC_APP_ENV="production"`): verify `/_next/static/...`, no dev banner, no `noindex`, `robots.txt` + 32 SVGs in `client/out/avatars/`.
2. **Dev static build** (`NEXT_PUBLIC_BASE_PATH="/dev"`, `NEXT_PUBLIC_APP_ENV="dev"`): verify `/dev/_next/static/...` (no root `/_next/` leaks or double slashes), `<meta name="robots" content="noindex, nofollow">`, and 32 SVGs in `client/out/avatars/`.
3. **Avatar resolution test**: `cd client && npx tsx test-avatar-resolution.ts` (including `/dev` `basePath` assertions).
4. **Backend build**: `cd server && npm run build` and verify `GET /api/health` includes `environment`.

### End-to-End Live Verification (Post-Deploy)
1. Confirm `https://<custom-domain>/` renders production cleanly with `fc_token` and talks to `flipped-classroom.onrender.com`.
2. Confirm `https://<custom-domain>/dev/` shows the dev banner, uses `fc_dev_token`, talks to `flipped-classroom-dev.onrender.com`, and logging in/out in `/dev/` does not affect the production tab.
3. Confirm `https://<custom-domain>/robots.txt` serves `Disallow: /dev/` and `https://<custom-domain>/dev/avatars/fox.svg` returns `200`.
