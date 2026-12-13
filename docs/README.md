# Học Liệu Số (Flipped Classroom) — Technical Documentation

Welcome to the technical documentation for **Học Liệu Số**, a Vietnamese-first **Flipped Classroom** e-learning platform for organizing, publishing, and discussing multi-format study materials (**Rich Text**, **YouTube videos**, and **Google Drive resources**).

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| [Architecture](./architecture.md) | System topology, monorepo layout, modular block model, static-export routing pattern, avatar pipeline, and UI/brand system. |
| [Database & Models](./database.md) | MongoDB/Mongoose connection modes, production safety flags, schema reference (`User`, `Category`, `StudyMaterial`, `Comment`), ER diagram, and seeder reference. |
| [REST API Reference](./api.md) | Complete endpoint catalog (`/api/health`, `/api/auth`, `/api/categories`, `/api/materials`, `/api/admin`, `/api/comments`), request/response payloads, RBAC rules, and server utilities. |
| [Frontend Guide](./frontend.md) | Next.js 14 App Router structure, route table, `AuthContext` & Axios interceptors, editor/renderer/discussion components, and static-export conventions. |
| [Auth & Security](./auth-and-security.md) | Gmail-only login, admin-only account provisioning, 2-layer password hashing flow, JWT lifecycle, RBAC matrix, XSS sanitization, and Super Admin safeguards. |
| [Setup & Deployment](./setup-and-deployment.md) | Environment variables, local development commands, database seeding, automated test scripts, GitHub Pages CI/CD, Render + `cron-job.org` keep-alive, and Vercel serverless config. |
| [Code Audit & Backlog](./code-audit.md) | Verified discrepancies against `README.md` / `specification.md`, prioritized security findings (P0), functional/UX bugs (P1), and cleanup items (P2). |
| [Plan: Developer Mode (`/dev/`)](./developer-mode-plan.md) | Step 1 plan for running a parallel `/dev/` environment on custom-domain GitHub Pages + `flipped-classroom-dev` Render service. |
| [Plan: User Welcome Email](./implementation-plan.md) | Step 2 plan for Admin user notification/activation emails (Google SMTP, password toggle, resend action, Phase 2 readiness). |

### Related Project Documents

- [Project README](../README.md) — High-level Vietnamese overview and quickstart.
- [Requirements Specification](../specification.md) — Original functional, pedagogical, visual, and acceptance requirements.
- [Implementation Chapter Report](./reports/chapterx_implementation.md) — Academic/research implementation write-up (also available as [PDF](./reports/chapterx_implementation.pdf)).

---

## Technology Stack Summary

| Layer | Technologies | Key Files |
| :--- | :--- | :--- |
| **Frontend** | Next.js 14 (App Router, `output: 'export'`), React 18, TypeScript 5, Tailwind CSS 3, TipTap v2, Axios, Lucide Icons, `Be Vietnam Pro` | [`client/package.json`](../client/package.json), [`client/next.config.mjs`](../client/next.config.mjs) |
| **Backend** | Node.js, Express 4, TypeScript 5 (`tsx` dev / `tsc` prod), Mongoose 8, JWT, `bcryptjs`, `sanitize-html`, Helmet, CORS, Morgan | [`server/package.json`](../server/package.json), [`server/src/index.ts`](../server/src/index.ts) |
| **Database** | MongoDB (Atlas in production, local MongoDB or dev-only `mongodb-memory-server` fallback) | [`server/src/config/db.ts`](../server/src/config/db.ts), [`server/src/models/`](../server/src/models) |
| **Hosting & CI/CD** | GitHub Pages (static frontend via GitHub Actions), Render (primary backend + `cron-job.org` keep-alive), Vercel serverless entry | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [`server/vercel.json`](../server/vercel.json) |

---

## Monorepo Layout

```text
FlippedClassroom/
├── .github/workflows/
│   ├── ci.yml                     # Frontend build, avatar check & GitHub Pages deploy
│   └── keep-alive.yml             # Manual fallback ping for Render backend
├── client/                        # Next.js 14 static-export frontend
│   ├── public/avatars/            # 32 generated preset SVG avatars
│   └── src/
│       ├── app/                   # App Router pages ((public), (auth), (protected), dashboard)
│       ├── components/            # editor/, layout/, materials/, user/
│       ├── context/               # AuthContext.tsx
│       ├── lib/                   # api.ts, avatars.ts, crypto.ts
│       └── types/                 # Shared TypeScript interfaces
├── server/                        # Express + Mongoose REST API
│   ├── api/index.ts               # Vercel serverless adapter
│   ├── scripts/                   # generate-avatars.ts, keep-alive.ts
│   ├── src/
│   │   ├── config/                # db.ts (connection & production safety)
│   │   ├── controllers/           # auth, category, material, admin, comment
│   │   ├── middlewares/           # auth.ts (JWT + RBAC), errorHandler.ts
│   │   ├── models/                # User, Category, StudyMaterial, Comment
│   │   ├── routes/                # Express route modules
│   │   ├── utils/                 # avatars.ts, crypto.ts, parsers.ts
│   │   ├── index.ts               # Express app bootstrap & standalone listener
│   │   └── seeder.ts              # Super Admin bootstrap & sample data seeder
│   └── test-*.ts                  # Standalone tsx integration/unit test scripts
├── docs/                          # Technical documentation (this folder) & reports/
├── package.json                   # Monorepo root convenience scripts
├── README.md                      # Vietnamese project overview
└── specification.md               # Formal requirements specification
```
