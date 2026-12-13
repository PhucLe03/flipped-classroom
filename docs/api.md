# Backend REST API Reference

Base URL (local default): `http://localhost:5000/api`  
Server entry point: [`server/src/index.ts`](../server/src/index.ts)

---

## 1. Conventions

### Authentication Header
Protected endpoints require a Bearer JWT returned by `POST /api/auth/login`:

```http
Authorization: Bearer <jwt_token>
```

### Standard Response Envelopes

Success:
```json
{
  "success": true,
  "message": "...",
  "data": {},
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 25,
    "totalPages": 3
  }
}
```

Error ([`server/src/middlewares/errorHandler.ts`](../server/src/middlewares/errorHandler.ts)):
```json
{
  "success": false,
  "message": "Thông báo lỗi tiếng Việt"
}
```

Common HTTP status codes:
- `400` — Validation error, duplicate key (`11000`), or business rule failure.
- `401` — Missing/invalid/expired JWT, or inactive/deleted user.
- `403` — Insufficient role or ownership permissions, disabled feature (`register`), or locked account.
- `404` — Resource not found.
- `503` — Database middleware failed to establish MongoDB connection.

---

## 2. Health Check

### `GET /api/health`
- **Auth**: Public (bypasses lazy DB connection middleware).
- **Response `200`**:
```json
{
  "status": "ok",
  "service": "Flipped Classroom API",
  "uptime": 120,
  "database": "connected",
  "databaseInfo": {
    "mode": "remote",
    "host": "cluster0.example.mongodb.net",
    "name": "flipped_classroom",
    "persistent": true
  },
  "timestamp": "2026-12-12T07:30:00.000Z"
}
```
Includes a `warning` string if `databaseInfo.mode === "memory"`.

---

## 3. Authentication & Profile (`/api/auth`)

Routes: [`server/src/routes/authRoutes.ts`](../server/src/routes/authRoutes.ts)  
Controller: [`server/src/controllers/authController.ts`](../server/src/controllers/authController.ts)

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/auth/register` | Public | **Disabled (`403`)** — Public registration is closed; accounts are provisioned exclusively by Admins. |
| `POST /api/auth/login` | Public | Authenticates an active `@gmail.com` user using 2-layer password verification, transitions `activationStatus` from `'pending'` to `'active'` on first login (recording `activatedAt`), and issues a 7-day JWT. |
| `GET /api/auth/me` | `protect` | Returns the authenticated user's profile (`id`, `fullName`, `email`, `role`, `avatar`, `bio`, `phone`, `createdAt`). |
| `PUT /api/auth/profile` | `protect` | Updates `fullName` (2–100 chars, no `<` or `>`), `avatar` (preset whitelist or `""`), `bio` (≤500), and `phone` (≤20). |
| `PUT /api/auth/change-password` | `protect` | Verifies `currentPassword`, rejects reuse of current password, and stores `newPassword` via 2-layer hashing. |

### Request / Response Details

#### `POST /api/auth/login`
- **Body**: `{ "email": "user@gmail.com", "password": "<64-char SHA-256 client hash or plaintext>" }`
- **Validation**: Requires `@gmail.com` suffix; user must exist and have `isActive: true`.
- **Response `200`**: `{ success: true, message, token, user: { id, fullName, email, role, avatar, bio } }`

#### `PUT /api/auth/profile`
- **Body**: `{ "fullName"?: string, "avatar"?: string, "bio"?: string, "phone"?: string }`
- **Avatar rule**: Validated by `isValidAvatar()` against the 32 preset IDs in [`server/src/utils/avatars.ts`](../server/src/utils/avatars.ts) (accepts `'fox'`, `'preset:fox'`, or `''` to clear).

#### `PUT /api/auth/change-password`
- **Body**: `{ "currentPassword": string, "newPassword": string }` (accepts client SHA-256 hashes or plaintext ≥6 chars).

---

## 4. Categories / Subjects (`/api/categories`)

Routes: [`server/src/routes/categoryRoutes.ts`](../server/src/routes/categoryRoutes.ts)  
Controller: [`server/src/controllers/categoryController.ts`](../server/src/controllers/categoryController.ts)

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/categories` | Public | Lists all active categories sorted by `order ASC, name ASC`, enriched with `materialCount` (count of `published` materials per category). |
| `GET /api/categories/:slug` | Public | Fetches a single active category by `slug`. |
| `POST /api/categories` | `admin` | Creates a category. Body: `{ name, description?, icon?, order? }`. Auto-generates unique `slug`. |
| `PUT /api/categories/:id` | `admin` | Updates `name` (regenerates `slug`), `description`, `icon`, `order`, `isActive`. |
| `DELETE /api/categories/:id` | `admin` | Deletes a category if and only if zero `StudyMaterial` documents reference it (`400` otherwise). |

---

## 5. Study Materials (`/api/materials`)

Routes: [`server/src/routes/materialRoutes.ts`](../server/src/routes/materialRoutes.ts)  
Controller: [`server/src/controllers/materialController.ts`](../server/src/controllers/materialController.ts)

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/materials` | `protect` | Searches and filters `published` materials with pagination. |
| `GET /api/materials/slug/:slug` | `protect` | Fetches a single `published` material by slug, increments `viewCount` by 1, and returns `blocks` sorted by `order`. |
| `GET /api/materials/teacher/mine` | `teacher`, `admin` | Lists the authenticated user's own materials plus summary `metrics` (`totalMaterials`, `published`, `drafts`, `totalViews`). |
| `GET /api/materials/:id` | `protect` + owner/`admin` | Fetches any material by MongoDB `_id` (including drafts) for editing/preview. |
| `POST /api/materials` | `teacher`, `admin` | Creates a new study material; generates unique slug and processes/sanitizes `blocks`. |
| `PUT /api/materials/:id` | `teacher` (owner), `admin` | Updates metadata, publication status, and `blocks`. Regenerates slug if `title` changes. |
| `DELETE /api/materials/:id` | `teacher` (owner), `admin` | Permanently deletes a study material. |

### Query Parameters for `GET /api/materials`

| Param | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `q` | `string` | — | Case-insensitive regex match against `title` or `description`. |
| `subject` | `string` | — | Category MongoDB ObjectId or `slug`. |
| `teacher` | `string` | — | Author `User` ObjectId (`authorId`). |
| `level` | `string` | — | Exact match on `educationalLevel` (`Lớp 10`, `Lớp 11`, `Lớp 12`, `Đại học`, `Chung`). |
| `format` | `string` | — | Matches materials containing at least one block of type `youtube`, `gdrive`, or `rich_text`. |
| `sort` | `string` | `newest` | `newest`, `oldest`, `popular` (`viewCount DESC`), or `title` (`A–Z`). |
| `page` | `number` | `1` | 1-based page number. |
| `limit` | `number` | `12` | Page size (clamped `1..50`). |

### Query Parameters for `GET /api/materials/teacher/mine`
- `status`: optional filter (`draft`, `published`, `unpublished`)
- `page` (default `1`), `limit` (default `20`, max `50`)

### Server-Side Block Processing (`processBlocks` + [`parsers.ts`](../server/src/utils/parsers.ts))
On every `POST` and `PUT`:
- `rich_text` → `sanitizeRichText()` strips disallowed tags/scripts via `sanitize-html` and rewrites `<a>` tags to `target="_blank" rel="noopener noreferrer"`.
- `youtube` → `extractYouTubeId()` parses `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/embed/`, and `youtube.com/shorts/` URLs into `youtubeVideoId`.
- `gdrive` → `extractGDriveId()` parses `/file/d/<id>`, `?id=<id>`, and `/folders/<id>` into `gdriveFileId`.
- Vietnamese titles → `generateSlug()` normalizes Vietnamese diacritics (`đ` → `d`, etc.) into lowercase hyphenated URL slugs.

---

## 6. Administration (`/api/admin`)

Routes: [`server/src/routes/adminRoutes.ts`](../server/src/routes/adminRoutes.ts) — all routes apply `router.use(protect, requireRole('admin'))`.  
Controller: [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts)

| Method & Path | Description |
| :--- | :--- |
| `GET /api/admin/stats` | Returns platform metrics: `totalUsers`, `totalTeachers`, `totalStudents`, `totalAdmins`, `totalMaterials`, `publishedMaterials`, `draftMaterials`, `totalCategories`, `totalViews`. |
| `GET /api/admin/users` | Paginated user list (`passwordHash` omitted). Params: `role` (`student`\|`teacher`\|`admin`), `q` (search `fullName`/`email`), `page` (default `1`), `limit` (default `10`, max `100`). |
| `POST /api/admin/users` | Provisions a new `@gmail.com` account with `activationStatus: 'pending'` (`Chờ kích hoạt`) and optionally emails credentials via Resend/SMTP. Body: `{ fullName, email, role?, password?, sendEmail?: boolean (default true), autoGeneratePassword?: boolean }`. Returns `data`, `emailDelivery` (`{ attempted, sent, provider, error }`), and a one-time `generatedPassword` fallback only when auto-generated and email was not delivered. |
| `POST /api/admin/users/:id/resend-welcome` | Generates a fresh temporary initial password, updates `passwordHash`, resets `activationStatus: 'pending'` & `mustChangePassword: true`, and re-sends the Vietnamese login email. Blocks Super Admin (`400`) and locked accounts (`400`). Returns `emailDelivery` (and one-time `generatedPassword` if delivery fails). |
| `PUT /api/admin/users/:id` | Updates `fullName`, `role`, and/or `isActive`. Protects Super Admin from demotion or deactivation. |
| `PATCH /api/admin/users/:id/role` | Legacy endpoint to update a user's `role`. *(See [Auth & Security](./auth-and-security.md) regarding Super Admin guard gap.)* |
| `PATCH /api/admin/users/:id/status` | Legacy endpoint to toggle `isActive`. *(See [Auth & Security](./auth-and-security.md).)* |
| `DELETE /api/admin/users/:id` | Permanently deletes a user account (blocks deleting Super Admin). |
| `GET /api/admin/materials` | Paginated list of all materials across all authors/statuses. Params: `status`, `subject`, `q`, `page` (default `1`), `limit` (default `20`, max `100`). |

---

## 7. Lesson Discussions / Comments (`/api/comments`)

Routes: [`server/src/routes/commentRoutes.ts`](../server/src/routes/commentRoutes.ts)  
Controller: [`server/src/controllers/commentController.ts`](../server/src/controllers/commentController.ts)

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/comments/materials/:materialId` | Public *(see note)* | Returns 2-tier grouped comments for a lesson (`materialId` accepts either MongoDB ObjectId or lesson `slug`). Root comments sorted newest-first; replies sorted oldest-first. Returns `data`, `totalRoot`, `totalComments`. |
| `POST /api/comments/materials/:materialId` | `protect` | Posts a level-1 root comment (`parentId: null`). Body: `{ content }`. Accepts ObjectId or `slug`. |
| `POST /api/comments/:commentId/reply` | `protect` | Posts a level-2 reply. If `:commentId` is already a level-2 reply, attaches to its level-1 `parentId` to cap nesting at 2 levels. Body: `{ content }`. |
| `DELETE /api/comments/:commentId` | `protect` (author only) | Soft-deletes a comment by setting `status: 'deleted'`. Subsequent fetches replace its text with `"Bình luận này đã được xóa bởi người gửi."`. |

> **Security Note:** `GET /api/comments/materials/:materialId` currently lacks `protect` middleware and populates `authorId.email`. See [Code Audit](./code-audit.md) for remediation details.
