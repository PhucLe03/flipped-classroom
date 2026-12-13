# Frontend Guide & Component Reference

The frontend (`client/`) is a **Next.js 14 App Router** application written in TypeScript, styled with **Tailwind CSS 3**, and configured for **static export** (`output: 'export'`).

---

## 1. Application Routes (`client/src/app/`)

All user-facing routes use Vietnamese slugs. Route groups `(public)`, `(auth)`, and `(protected)` organize source files without affecting URL paths.

| Route | Source File | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | [`src/app/page.tsx`](../client/src/app/page.tsx) | Public | Landing page: Yellow-Blue hero, 3 Flipped Classroom pillars, featured subjects, multi-format preview card. |
| `/mon-hoc` | [`src/app/(public)/mon-hoc/page.tsx`](../client/src/app/%28public%29/mon-hoc/page.tsx) | Public | Subject directory linking to `/tai-lieu?subject=<slug>` *(currently hardcoded 6 subjects; see [Code Audit](./code-audit.md))*. |
| `/gioi-thieu` | [`src/app/(public)/gioi-thieu/page.tsx`](../client/src/app/%28public%29/gioi-thieu/page.tsx) | Public | Overview of Flipped Classroom pedagogy and platform stack. |
| `/dang-nhap` | [`src/app/(auth)/dang-nhap/page.tsx`](../client/src/app/%28auth%29/dang-nhap/page.tsx) | Public | Gmail-only login form; hashes password via WebCrypto SHA-256 and redirects to `?redirect=` or `/tai-lieu`. |
| `/dang-ky` | [`src/app/(auth)/dang-ky/page.tsx`](../client/src/app/%28auth%29/dang-ky/page.tsx) | Public | Informational notice explaining admin-only account provisioning. |
| `/tai-lieu` | [`src/app/(protected)/tai-lieu/page.tsx`](../client/src/app/%28protected%29/tai-lieu/page.tsx) | Any logged-in user | Study-material library with keyword search, subject chips, format filters, grade level, and sort dropdown. |
| `/tai-lieu/chi-tiet` | [`src/app/(protected)/tai-lieu/chi-tiet/page.tsx`](../client/src/app/%28protected%29/tai-lieu/chi-tiet/page.tsx) | Any logged-in user | Static-export lesson viewer using `?slug=<slug>` → renders `MaterialDetailClient`. |
| `/tai-lieu/[slug]` | [`src/app/(protected)/tai-lieu/[slug]/page.tsx`](../client/src/app/%28protected%29/tai-lieu/%5Bslug%5D/page.tsx) | Any logged-in user | Dynamic slug wrapper (`generateStaticParams` emits `preview` only) → renders [`MaterialDetailClient.tsx`](../client/src/app/%28protected%29/tai-lieu/%5Bslug%5D/MaterialDetailClient.tsx). |
| `/tai-khoan` | [`src/app/(protected)/tai-khoan/page.tsx`](../client/src/app/%28protected%29/tai-khoan/page.tsx) | Any logged-in user | Account settings: display name, 32-preset SVG avatar picker with live preview, and password change form. |
| `/dashboard/giao-vien` | [`src/app/dashboard/giao-vien/page.tsx`](../client/src/app/dashboard/giao-vien/page.tsx) | `teacher`, `admin` | Teacher dashboard: summary metrics, own materials table, quick publish/draft toggle, edit & delete actions. |
| `/dashboard/giao-vien/tao-tai-lieu` | [`src/app/dashboard/giao-vien/tao-tai-lieu/page.tsx`](../client/src/app/dashboard/giao-vien/tao-tai-lieu/page.tsx) | `teacher`, `admin` | New study-material authoring form combining metadata fields and `BlockManager`. |
| `/dashboard/giao-vien/chinh-sua` | [`src/app/dashboard/giao-vien/chinh-sua/page.tsx`](../client/src/app/dashboard/giao-vien/chinh-sua/page.tsx) | `teacher`, `admin` | Static-export edit entrypoint using `?id=<objectId>` → renders `EditMaterialClient`. |
| `/dashboard/giao-vien/chinh-sua/[id]` | [`src/app/dashboard/giao-vien/chinh-sua/[id]/page.tsx`](../client/src/app/dashboard/giao-vien/chinh-sua/%5Bid%5D/page.tsx) | `teacher`, `admin` | Dynamic edit wrapper (`generateStaticParams` emits `sample` only) → renders [`EditMaterialClient.tsx`](../client/src/app/dashboard/giao-vien/chinh-sua/%5Bid%5D/EditMaterialClient.tsx). |
| `/dashboard/quan-tri` | [`src/app/dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx) | `admin` | Admin dashboard: platform KPIs + 3 tabs (**Users** with role sub-tabs, pagination, create modal with password toggle + welcome email delivery, always-available resend-email row action, copyable failure fallback card, edit modal; **Categories** create/delete; **Materials** overview & delete). |

---

## 2. State Management & Core Libraries (`client/src/context/`, `client/src/lib/`)

### `AuthContext` ([`src/context/AuthContext.tsx`](../client/src/context/AuthContext.tsx))
Wraps the entire app in [`src/app/layout.tsx`](../client/src/app/layout.tsx) and exposes `useAuth()`:
- **State**: `user`, `token`, `loading`.
- **Session Bootstrap**: On mount, hydrates `fc_token` and `fc_user` from `localStorage`, then validates the session against `GET /api/auth/me`. On failure, clears storage and resets state.
- **Methods**:
  - `login(email, password)` — Pre-hashes password with `hashPasswordClient()`, calls `POST /api/auth/login`, saves `fc_token` & `fc_user`.
  - `register(...)` — Legacy helper calling `POST /api/auth/register` (returns `403` from backend).
  - `logout()` — Clears `localStorage` and redirects to `/dang-nhap`.
  - `refreshProfile()`, `updateProfile({ fullName?, avatar? })`, `changePassword(currentPassword, newPassword)`.

### Axios API Client ([`src/lib/api.ts`](../client/src/lib/api.ts))
- **Base URL normalization**: Reads `NEXT_PUBLIC_API_URL` (default `http://localhost:5000/api`), strips trailing slashes, and appends `/api` if missing.
- **Request interceptor**: Injects `Authorization: Bearer <fc_token>` from `localStorage`.
- **Response interceptor**: On HTTP `401`, clears `fc_token` and `fc_user` (except when pathname matches `/dang-nhap` or `/dang-ky`).

### Client Hashing ([`src/lib/crypto.ts`](../client/src/lib/crypto.ts))
- `hashPasswordClient(password, email)` computes `SHA-256("${password}:${email.toLowerCase().trim()}")` via `window.crypto.subtle.digest` and returns a 64-char lowercase hex string (falls back to raw password if WebCrypto is unavailable, e.g., non-HTTPS non-localhost context).

### Preset Avatar Resolver ([`src/lib/avatars.ts`](../client/src/lib/avatars.ts))
- Defines `AVATAR_CATEGORIES` (4 categories × 8 presets = 32 avatars) and `PRESET_MAP`.
- `cleanAvatarId(value)` strips legacy `preset:` prefix and validates against `PRESET_MAP`.
- `getAvatarUrl(value)` resolves `/avatars/<id>.svg` or `${NEXT_PUBLIC_BASE_PATH}/avatars/<id>.svg` depending on whether `window.location.pathname` begins with `NEXT_PUBLIC_BASE_PATH` (enabling the same build to serve under both custom domains and GitHub Pages subpaths).

---

## 3. Component Catalog (`client/src/components/`)

### Layout (`components/layout/`)
- [`Navbar.tsx`](../client/src/components/layout/Navbar.tsx): Sticky glass header with brand logo, primary navigation links, role-aware profile dropdown (links to `/tai-khoan`, teacher/admin dashboards, create material, logout), and responsive mobile drawer.
- [`Footer.tsx`](../client/src/components/layout/Footer.tsx): 4-column footer with platform summary, explore links, subjects list, and contact placeholders.
- [`ProtectedRoute.tsx`](../client/src/components/layout/ProtectedRoute.tsx): Client-side auth & `allowedRoles` guard; shows spinner while `loading`, redirects unauthenticated visitors to `/dang-nhap?redirect=<pathname>` and unauthorized roles to `/`.
  - **Best Practice**: Wrap an inner child component inside `<ProtectedRoute>` (as done in `tai-khoan/page.tsx`) so data-fetching `useEffect` hooks do not fire before auth completes.

### Content Authoring (`components/editor/`)
- [`BlockManager.tsx`](../client/src/components/editor/BlockManager.tsx): Jupyter-style cell editor supporting:
  - Inserting `rich_text`, `youtube`, or `gdrive` blocks at index `0`, between any two cells, or at the end via `CellInserter` pills.
  - Reordering cells up/down and removing cells with automatic `order` re-indexing.
  - Real-time YouTube Video ID preview validation.
- [`TipTapEditor.tsx`](../client/src/components/editor/TipTapEditor.tsx): WYSIWYG editor built on `@tiptap/react`, `@tiptap/starter-kit` (H1–H3, bold, italic, bullet/ordered list, blockquote, horizontal rule, undo/redo), `@tiptap/extension-underline`, and `@tiptap/extension-link`.

### Study Material Display & Discussions (`components/materials/`)
- [`MaterialCard.tsx`](../client/src/components/materials/MaterialCard.tsx): Lesson card linking to `/tai-lieu/chi-tiet?slug=...`, showing cover image (or subject gradient fallback), subject & grade badges, available format icons (`Video`, `FolderOpen`, `FileText`), author avatar, view count, and publish date.
- [`BlockRenderer.tsx`](../client/src/components/materials/BlockRenderer.tsx): Renders each `ContentBlock` by `type`:
  - `youtube` → embeds [`MovieClip.tsx`](../client/src/components/materials/MovieClip.tsx) (`https://www.youtube.com/embed/<videoId>`) + external YouTube link.
  - `gdrive` → renders collapsible Google Drive preview iframe (`https://drive.google.com/file/d/<fileId>/preview`) + external "Mở trong Drive" CTA.
  - `rich_text` → renders server-sanitized HTML via `dangerouslySetInnerHTML` inside `.tiptap-content.prose-educational`.
- [`DiscussionSection.tsx`](../client/src/components/materials/DiscussionSection.tsx): Full 2-tier Q&A forum per lesson:
  - Root question form + per-thread reply boxes (supports `Ctrl+Enter` / `Cmd+Enter` submit).
  - Role badges (`Quản trị viên`, `Giáo viên`, `Học sinh`), Vietnamese relative timestamps, and author-only soft deletion.

### User (`components/user/`)
- [`UserAvatar.tsx`](../client/src/components/user/UserAvatar.tsx): 3-tier rendering fallback:
  1. Preset SVG from `/avatars/<id>.svg` (with automatic `/flipped-classroom/avatars/` → `/avatars/` retry on load error).
  2. Direct `http(s)://` avatar URL (supports legacy seeded Unsplash images).
  3. Initial-letter circular badge in `brand-blue`.

---

## 4. Static Export & Build Notes

Key settings in [`client/next.config.mjs`](../client/next.config.mjs):
- `output: 'export'` emits static HTML/JS/CSS into `client/out/`.
- `trailingSlash: true` generates `<route>/index.html` directories compatible with GitHub Pages.
- `images: { unoptimized: true }` disables Next.js server-side image optimization (standard `<img>` tags are used throughout components).
- `client/public/.nojekyll` ensures GitHub Pages serves `_next/` static chunks without Jekyll filtering.
- CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) explicitly verifies that all 32 SVG files exist in `client/out/avatars/` before uploading the Pages artifact.
