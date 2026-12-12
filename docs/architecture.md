# System Architecture

This document describes the runtime topology, major architectural decisions, and cross-cutting design patterns implemented in **Học Liệu Số (Flipped Classroom)**.

---

## 1. High-Level Topology

The system uses a **decoupled client-server architecture** where a statically exported Next.js frontend communicates over HTTPS JSON REST APIs with a Node.js/Express backend backed by MongoDB. Media assets (videos and downloadable documents) are referenced and embedded from **YouTube** and **Google Drive** rather than stored on the application server.

```mermaid
flowchart LR
    subgraph Browser["Client Browser (GitHub Pages Static Bundle)"]
        Router["Next.js 14 App Router (Static Export)"]
        Auth["AuthContext + localStorage (fc_token, fc_user)"]
        Hash["WebCrypto SHA-256 Pre-Hash"]
        Editor["BlockManager + TipTap Editor"]
        Viewer["BlockRenderer + MovieClip + DiscussionSection"]
        Avatars["Static SVG Avatars (/avatars/*.svg)"]

        Router --> Auth
        Auth --> Hash
        Router --> Editor
        Router --> Viewer
        Router --> Avatars
    end

    subgraph API["Backend API (Express on Render / Vercel)"]
        SecMW["Helmet + CORS + Morgan + JSON (10MB)"]
        DbMW["Lazy connectDB Middleware"]
        RbacMW["JWT protect + requireRole RBAC"]
        Controllers["Controllers (Auth, Category, Material, Admin, Comment)"]
        Utils["parsers.ts (sanitize-html, URL IDs, slug) + crypto.ts"]

        SecMW --> DbMW --> RbacMW --> Controllers --> Utils
    end

    subgraph Data["Persistence & External Services"]
        Mongo["MongoDB (Atlas / Local / Dev Memory)"]
        YT["YouTube Embeds"]
        GD["Google Drive File Previews"]
    end

    Auth -- "Axios + Bearer JWT" --> SecMW
    Controllers --> Mongo
    Viewer --> YT
    Viewer --> GD
```

---

## 2. Key Architectural Decisions

### 2.1 Modular Block-Based Lessons (Jupyter-Style Cells)

Instead of storing a lesson as a single monolithic HTML field, each `StudyMaterial` document embeds an ordered array of typed content blocks (`blocks: IContentBlock[]`):

- `rich_text`: Pedagogical notes authored in TipTap and sanitized server-side with `sanitize-html`.
- `youtube`: Video lecture URL parsed server-side into an 11-character `youtubeVideoId` and rendered in a 16:9 embed.
- `gdrive`: Google Drive sharing link parsed into a `gdriveFileId` with both an inline `/preview` iframe toggle and an external Drive link.

**Why:** Teachers can interleave multiple videos, theory sections, and worksheets in any instructional order (e.g., introductory video → theory summary → practice worksheet → home-study checklist) using [`BlockManager.tsx`](../client/src/components/editor/BlockManager.tsx).

### 2.2 Static Export (`output: 'export'`) & Query-Parameter Dynamic Routes

[`client/next.config.mjs`](../client/next.config.mjs) configures Next.js for static HTML export (`output: 'export'`, `trailingSlash: true`, `images.unoptimized: true`) so the frontend can be hosted for free on **GitHub Pages**.

Because static export cannot pre-render dynamic routes for study materials created at runtime:
- Dynamic route files (`tai-lieu/[slug]/page.tsx` and `dashboard/giao-vien/chinh-sua/[id]/page.tsx`) export minimal `generateStaticParams()` placeholders (`'preview'` and `'sample'`).
- Live navigation links route to static query-parameter entrypoints that render the same client components:
  - Lesson detail: `/tai-lieu/chi-tiet?slug=<slug>` → [`MaterialDetailClient.tsx`](../client/src/app/%28protected%29/tai-lieu/%5Bslug%5D/MaterialDetailClient.tsx)
  - Lesson edit: `/dashboard/giao-vien/chinh-sua?id=<objectId>` → [`EditMaterialClient.tsx`](../client/src/app/dashboard/giao-vien/chinh-sua/%5Bid%5D/EditMaterialClient.tsx)

### 2.3 Dual Hosting Support on Backend (Render Standalone + Vercel Serverless)

[`server/src/index.ts`](../server/src/index.ts) supports two runtime modes:
1. **Standalone Node.js server (Render / Local)**: When `process.env.VERCEL` is unset, `startServer()` connects to MongoDB, ensures the Super Admin account exists (`ensureSuperAdmin()`), conditionally runs `seedData(false)`, and binds `app.listen(PORT)`.
2. **Vercel Serverless**: [`server/vercel.json`](../server/vercel.json) rewrites all requests to [`server/api/index.ts`](../server/api/index.ts), which exports the Express `app` directly. A global middleware (`connectDB()`) ensures a cached Mongoose connection is established before handling any non-health route.

Because Render free-tier instances sleep after ~15 minutes of inactivity, [`server/scripts/keep-alive.ts`](../server/scripts/keep-alive.ts) and [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml) provide retry-capable `/api/health` pinging (with primary 10-minute scheduling delegated to `cron-job.org`).

### 2.4 Production Data-Safety Guardrails

[`server/src/config/db.ts`](../server/src/config/db.ts) and [`server/src/seeder.ts`](../server/src/seeder.ts) implement explicit safeguards against accidental data loss:
- Production detection checks `NODE_ENV === 'production' || Boolean(process.env.RENDER) || Boolean(process.env.VERCEL)` (important because Render does not set `NODE_ENV=production` by default).
- In-memory MongoDB fallback (`mongodb-memory-server`) is **disabled** whenever running in production or targeting a remote URI (such as `mongodb+srv://`), unless `ALLOW_MEMORY_DB=true` is explicitly set for tests.
- Auto-seeding on startup only runs on local/in-memory databases outside production (overrideable via `AUTO_SEED=true|false`).
- Destructive seeding (`seedData(true)`) throws an error on remote/production databases unless `ALLOW_DESTRUCTIVE_SEED=true` is set.

### 2.5 Zero-Storage Preset SVG Avatar Pipeline

Rather than supporting user image uploads or storing base64 strings in MongoDB:
1. [`server/scripts/generate-avatars.ts`](../server/scripts/generate-avatars.ts) generates 32 glossy emoji-on-gradient SVG files into `client/public/avatars/<id>.svg` across 4 categories (*Động vật*, *Khám phá*, *Học tập*, *Sở thích*).
2. [`server/src/utils/avatars.ts`](../server/src/utils/avatars.ts) validates profile updates against the 32-ID whitelist and stores only the clean ID (e.g., `'fox'`, `'rocket'`) in `User.avatar`.
3. [`client/src/lib/avatars.ts`](../client/src/lib/avatars.ts) resolves URLs dynamically across both custom domains (`/avatars/<id>.svg`) and subpath deployments (`${NEXT_PUBLIC_BASE_PATH}/avatars/<id>.svg`), while [`UserAvatar.tsx`](../client/src/components/user/UserAvatar.tsx) provides graceful fallback to legacy HTTP URLs or initial-letter badges.

### 2.6 Closed Academic Account Model & 2-Tier Discussions

- **Closed Access**: Public self-registration is disabled (`403` on `/api/auth/register`). Only Administrators can provision accounts, and all accounts must use `@gmail.com` addresses. Viewing the material library (`/tai-lieu`) and lesson details requires authentication.
- **2-Tier Flattened Discussions**: [`commentController.ts`](../server/src/controllers/commentController.ts) restricts comment nesting to 2 levels: root questions (`parentId: null`) sorted newest-first, and replies sorted chronologically. Replying to a level-2 reply automatically attaches to the level-1 parent (`parentComment.parentId || parentComment._id`). Deleted comments are soft-deleted (`status: 'deleted'`) with placeholder text so nested reply chains remain intact.

---

## 3. Visual Identity & Design System

The frontend follows the Yellow-Blue palette defined in [`specification.md`](../specification.md) and configured in [`client/tailwind.config.ts`](../client/tailwind.config.ts) and [`client/src/app/globals.css`](../client/src/app/globals.css):

| Token | Tailwind Key | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Primary Blue | `brand-blue` / `brand-blue-dark` | `#006199` / `#004c78` | Navigation, primary buttons, headings, active tabs |
| Light Blue | `brand-blue-light` | `#8ACFF8` | Card hover borders, text selection, secondary accents |
| Accent Yellow | `brand-yellow` / `brand-yellow-hover` | `#FFD444` / `#e6bd35` | Primary CTAs, badges, teacher actions |
| Light Yellow | `brand-yellow-light` | `#F4EB6C` | Subtle callouts and hero pills |
| Page Canvas | `bg-rare-wind` (`body`) | `#a8edea → #fed6e3` (135°) | Fixed gradient canvas beneath translucent `.glass-card` / `.glass-header` surfaces |

Typography uses Google Fonts **Be Vietnam Pro** (weights 300–800, `latin` + `vietnamese` subsets) loaded via `next/font/google` in [`client/src/app/layout.tsx`](../client/src/app/layout.tsx), paired with custom `.tiptap-content` / `.prose-educational` rules in `globals.css`.
