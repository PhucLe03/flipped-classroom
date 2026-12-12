# Code Audit, Known Issues & Spec Gaps

This document tracks verified discrepancies between project documentation (`README.md`, `specification.md`, `docs/reports/chapterx_implementation.md`) and the actual codebase, alongside prioritized security, functional, and code-quality issues discovered during static analysis.

---

## 1. Documentation & Specification Gaps

| Area | Documented Expectation | Current Implementation | Reference |
| :--- | :--- | :--- | :--- |
| **Sample Accounts & Quick Login** | `README.md` lists `@flippedclassroom.edu.vn` accounts and 1-click quick-login buttons on `/dang-nhap`. | Backend requires `@gmail.com`; seeder creates `hailua112003@gmail.com` and `*.fc@gmail.com`; `/dang-nhap` has no quick-login buttons. | [`authController.ts`](../server/src/controllers/authController.ts), [`seeder.ts`](../server/src/seeder.ts), [`dang-nhap/page.tsx`](../client/src/app/%28auth%29/dang-nhap/page.tsx) |
| **Self-Registration & Password Reset** | `specification.md` §17 lists registration and password reset. | `POST /api/auth/register` returns `403` (admin-only provisioning); only logged-in `PUT /api/auth/change-password` exists. | [`authController.ts`](../server/src/controllers/authController.ts), [`dang-ky/page.tsx`](../client/src/app/%28auth%29/dang-ky/page.tsx) |
| **Comment Moderation** | `docs/reports/chapterx_implementation.md` §X.2.2 requires teacher/admin moderation of inappropriate comments. | `DELETE /api/comments/:commentId` strictly enforces author-only deletion; `'hidden'` status in schema has no moderation endpoint. | [`commentController.ts`](../server/src/controllers/commentController.ts) |
| **CI Scope** | `README.md` states `ci.yml` performs automated testing & build. | `ci.yml` only builds & deploys `client/` to GitHub Pages; `server/` build and all 10 `test-*.ts` scripts are not run in CI. | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) |
| **Search Scope (FR-003)** | Spec and catalog search placeholder mention searching by teacher name. | `GET /api/materials` matches `q` only against `title` and `description`. | [`materialController.ts`](../server/src/controllers/materialController.ts), [`tai-lieu/page.tsx`](../client/src/app/%28protected%29/tai-lieu/page.tsx) |
| **SEO / Clean URLs (Sec. 20)** | Spec calls for `/tai-lieu/<subject>/<slug>`, `sitemap.xml`, `robots.txt`, and per-lesson metadata. | Static export routes via `/tai-lieu/chi-tiet?slug=...`; no `sitemap.xml`, `robots.txt`, or dynamic metadata exist. | [`next.config.mjs`](../client/next.config.mjs), [`MaterialCard.tsx`](../client/src/components/materials/MaterialCard.tsx) |
| **Rich-Text Toolbar (FR-006)** | Spec lists text alignment as a minimum editor feature. | `TipTapEditor` omits text alignment, image insertion, and tables. | [`TipTapEditor.tsx`](../client/src/components/editor/TipTapEditor.tsx) |

---

## 2. P0 — Security Findings

1. **CORS Allowlist Fallback Allows Every Origin**
   - **Location**: [`server/src/index.ts`](../server/src/index.ts) (CORS `origin` callback)
   - **Issue**: Both the allowlisted branch and the fallback branch call `callback(null, true)` with `credentials: true`.
   - **Fix**: Return `callback(new Error('Not allowed by CORS'))` (or `callback(null, false)`) for unmatched origins and allow configuring extra origins via environment variable.

2. **Hardcoded Personal Super Admin Credentials & Fallback Secrets**
   - **Location**: [`server/src/seeder.ts`](../server/src/seeder.ts), [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts), [`client/src/app/dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx), [`server/src/middlewares/auth.ts`](../server/src/middlewares/auth.ts), [`server/src/utils/crypto.ts`](../server/src/utils/crypto.ts)
   - **Issue**: Personal email `hailua112003@gmail.com` and plaintext password `'Admin@123456'` are committed in source (and the email is embedded in the client bundle). `JWT_SECRET` and `PASSWORD_PEPPER` silently fall back to hardcoded defaults.
   - **Fix**: Move `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `JWT_SECRET`, and `PASSWORD_PEPPER` to required environment variables in production (fail fast if missing), and expose an `isSuperAdmin` boolean flag from the API instead of hardcoding the email in the frontend.

3. **Bcrypt 72-Byte Input Truncation Drops Most of Server Pepper**
   - **Location**: [`server/src/utils/crypto.ts`](../server/src/utils/crypto.ts)
   - **Issue**: `clientHash` (64 ASCII bytes) + `PEPPER` (36 bytes default) = 100 bytes; `bcryptjs` silently truncates at 72 bytes, discarding all pepper bytes after character 8.
   - **Fix**: Compute `crypto.createHmac('sha256', PEPPER).update(clientHash).digest('base64')` (44 bytes, safely under 72 bytes) before calling `bcrypt.hash()`, keeping the legacy `clientHash + PEPPER` branch as a verification fallback during migration.

4. **Super Admin Protection Missing on Legacy `PATCH` Admin Routes**
   - **Location**: [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts) (`updateUserRole`, `toggleUserStatus`)
   - **Issue**: Unlike `updateUser` and `deleteUser`, the legacy `PATCH /api/admin/users/:id/role` and `PATCH /api/admin/users/:id/status` routes do not block demoting or deactivating the Super Admin.
   - **Fix**: Add the same Super Admin guard to both handlers or remove the unused legacy routes.

5. **Unauthenticated Comments Endpoint & Email Leakage**
   - **Location**: [`server/src/routes/commentRoutes.ts`](../server/src/routes/commentRoutes.ts), [`server/src/controllers/commentController.ts`](../server/src/controllers/commentController.ts), [`server/src/controllers/materialController.ts`](../server/src/controllers/materialController.ts)
   - **Issue**: `GET /api/comments/materials/:materialId` has no `protect` middleware, accepts lesson slugs, and populates author `email`. `materialController` also returns author `email` on every material response.
   - **Fix**: Add `protect` to `GET /api/comments/materials/:materialId` and remove `email` from `.populate('authorId', ...)` outside admin endpoints.

6. **Unescaped Regex Injection / ReDoS in Search Queries**
   - **Location**: [`server/src/controllers/materialController.ts`](../server/src/controllers/materialController.ts), [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts)
   - **Issue**: `new RegExp(q.trim(), 'i')` passes raw user input directly to `RegExp`, risking 500 errors on invalid patterns and ReDoS on crafted payloads.
   - **Fix**: Escape regex metacharacters (`q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`) or use MongoDB `$text` search.

7. **Open Redirect on `/dang-nhap`**
   - **Location**: [`client/src/app/(auth)/dang-nhap/page.tsx`](../client/src/app/%28auth%29/dang-nhap/page.tsx)
   - **Issue**: `searchParams.get('redirect')` is passed directly to `router.push()` without restricting to internal paths.
   - **Fix**: Accept `redirect` only when it matches `/^\/(?!\/)/`; otherwise default to `'/tai-lieu'`.

8. **Missing Rate Limiting, Weak Client-Hash Password Check & Unbounded `style` Attribute**
   - **Locations**: [`server/src/index.ts`](../server/src/index.ts), [`server/src/controllers/authController.ts`](../server/src/controllers/authController.ts), [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts), [`server/src/utils/parsers.ts`](../server/src/utils/parsers.ts)
   - **Issues**:
     - No rate limiting on `/api/auth/login`.
     - `changePassword` skips minimum length validation when given a 64-char hash, and `createUser` performs no minimum length check.
     - `sanitizeRichText` allows arbitrary `style` attributes on `*` without `allowedStyles`.

---

## 3. P1 — Functional & UX Bugs

1. **Seeded Users Cannot Update Display Name Without Changing Avatar**
   - **Location**: [`server/src/seeder.ts`](../server/src/seeder.ts) + [`client/src/app/(protected)/tai-khoan/page.tsx`](../client/src/app/%28protected%29/tai-khoan/page.tsx)
   - **Issue**: Seeded users have Unsplash `https://...` avatar URLs. Saving only a `fullName` change on `/tai-khoan` still submits the legacy `avatar` URL, which fails `isValidAvatar()` with HTTP `400`.
   - **Fix**: Only include `avatar` in the `PUT /api/auth/profile` payload when `avatar !== (user.avatar || '')`, and update seeded users to use valid preset IDs.

2. **Missing Pagination & Un-Debounced Search on Core Listings**
   - **Locations**: [`tai-lieu/page.tsx`](../client/src/app/%28protected%29/tai-lieu/page.tsx), [`dashboard/giao-vien/page.tsx`](../client/src/app/dashboard/giao-vien/page.tsx), [`dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx) (Materials tab)
   - **Issue**: Catalog caps at `limit=12` and dashboards cap at `limit=20` with no pagination UI, making older materials unreachable. Catalog search triggers an uncanceled API request on every keystroke.

3. **Eager Data Fetching Before `<ProtectedRoute>` Guard & Double `viewCount` Increment**
   - **Locations**: [`MaterialDetailClient.tsx`](../client/src/app/%28protected%29/tai-lieu/%5Bslug%5D/MaterialDetailClient.tsx), [`tai-lieu/page.tsx`](../client/src/app/%28protected%29/tai-lieu/page.tsx), [`dashboard/giao-vien/page.tsx`](../client/src/app/dashboard/giao-vien/page.tsx), [`EditMaterialClient.tsx`](../client/src/app/dashboard/giao-vien/chinh-sua/%5Bid%5D/EditMaterialClient.tsx), [`dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx)
   - **Issue**: Rendering `<ProtectedRoute>` around the JSX return allows parent `useEffect` calls to run before authentication completes (causing 401 redirects that race with `ProtectedRoute`). In `MaterialDetailClient`, React StrictMode also invokes `GET /materials/slug/:slug` twice in development, incrementing `viewCount` by 2.
   - **Fix**: Split protected pages into an outer `<ProtectedRoute>` wrapper and an inner content component (matching `tai-khoan/page.tsx`).

4. **Hardcoded Subject Lists on `/` and `/mon-hoc`**
   - **Locations**: [`client/src/app/page.tsx`](../client/src/app/page.tsx), [`client/src/app/(public)/mon-hoc/page.tsx`](../client/src/app/%28public%29/mon-hoc/page.tsx)
   - **Issue**: Hardcodes 6 static subjects (omitting seeded `Ngữ văn` and any admin-added categories) and fake counts (`15+ tài liệu`, etc.) instead of querying `GET /api/categories`.

5. **YouTube `autoplay=1` & Google Drive Folder Preview Failure**
   - **Locations**: [`MovieClip.tsx`](../client/src/components/materials/MovieClip.tsx), [`BlockRenderer.tsx`](../client/src/components/materials/BlockRenderer.tsx)
   - **Issue**: `MovieClip` sets `autoplay=1` and default `id="video"` (multiple YouTube blocks on one lesson autoplay simultaneously with duplicate IDs). `BlockRenderer` always embeds `/file/d/<id>/preview`, which fails for Google Drive `/folders/<id>` URLs.

6. **Orphaned Records & Incomplete Metrics on Backend**
   - **Locations**: [`materialController.ts`](../server/src/controllers/materialController.ts), [`adminController.ts`](../server/src/controllers/adminController.ts), [`seeder.ts`](../server/src/seeder.ts), [`errorHandler.ts`](../server/src/middlewares/errorHandler.ts)
   - **Issues**:
     - Deleting a material does not delete its `Comment` documents.
     - Deleting a user allows self-deletion and leaves materials/comments with dangling `authorId`.
     - `getMyMaterials` omits `unpublished` items from `metrics.totalMaterials`.
     - `seedData(true)` does not clear `Comment`.
     - `errorHandler.ts` does not map Mongoose `CastError` (invalid ObjectId) to `400`/`404` or `TokenExpiredError` to `401`.
     - Vercel serverless mode skips `ensureSuperAdmin()` on cold start.

---

## 4. P2 — Styling, Tooling & Code Cleanup

- **Invalid Tailwind v3 Utility Classes**: The client uses `tailwindcss@^3.4.3` with `plugins: []`, so Tailwind v4 tokens (`shadow-xs`, `shadow-2xs`, `backdrop-blur-xs`, `pl-13`, `px-4.5`, `h-4.5`, `w-4.5`) and `tailwindcss-animate` classes (`animate-in`, `fade-in`, `zoom-in-95`) produce no CSS rules.
- **Trailing Slash Mismatch in Axios 401 Interceptor**: [`client/src/lib/api.ts`](../client/src/lib/api.ts) checks `currentPath !== '/dang-nhap'`, whereas `trailingSlash: true` produces `'/dang-nhap/'`.
- **Unused Dependencies & Dead Code**:
  - `server/package.json`: unused `zod`.
  - `client/package.json`: unused `react-youtube`.
  - Root `package.json`: `npm run dev` invokes `concurrently`, which is not declared in `devDependencies`.
  - [`materialController.ts`](../server/src/controllers/materialController.ts#L2): typo unused import `import mongoose from 'express';`.
  - [`authController.ts`](../server/src/controllers/authController.ts#L2): unused `bcrypt` import; `JWT_EXPIRES_IN` env var is unused.
  - [`dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx): dead handlers `handleRoleChange` and `handleToggleUserStatus`; missing UI for Category editing (`PUT /api/categories/:id`) and User search (`?q=`).
  - [`TipTapEditor.tsx`](../client/src/components/editor/TipTapEditor.tsx): unused `placeholder` prop; `content` prop is only read on initial mount.
