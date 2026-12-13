# Database & Mongoose Models Reference

The backend persists all application data in **MongoDB** using **Mongoose 8** (`server/src/models/`).

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ STUDY_MATERIAL : "authors (authorId)"
    CATEGORY ||--o{ STUDY_MATERIAL : "classifies (subjectId)"
    STUDY_MATERIAL ||--o{ COMMENT : "discusses (materialId)"
    USER ||--o{ COMMENT : "writes (authorId)"
    COMMENT ||--o{ COMMENT : "replies (parentId, max 2 levels)"

    USER {
        ObjectId _id PK
        string fullName
        string email UK
        string passwordHash
        string role "student | teacher | admin"
        string avatar "preset ID or URL"
        string bio
        string phone
        boolean isActive
        string activationStatus "pending | active"
        date activatedAt
        boolean mustChangePassword
        date welcomeEmailSentAt
        date createdAt
        date updatedAt
    }

    CATEGORY {
        ObjectId _id PK
        string name UK
        string slug UK
        string description
        string icon
        number order
        boolean isActive
        date createdAt
        date updatedAt
    }

    STUDY_MATERIAL {
        ObjectId _id PK
        string title
        string slug UK
        string description
        ObjectId subjectId FK
        ObjectId authorId FK
        string status "draft | published | unpublished"
        string coverImage
        string educationalLevel
        ContentBlock[] blocks "embedded ordered cells"
        number viewCount
        date publishedAt
        date createdAt
        date updatedAt
    }

    COMMENT {
        ObjectId _id PK
        ObjectId materialId FK
        ObjectId authorId FK
        ObjectId parentId FK "nullable (root = null)"
        string content
        string status "active | hidden | deleted"
        date createdAt
        date updatedAt
    }
```

---

## 2. Connection Lifecycle & Data-Safety Modes

Implemented in [`server/src/config/db.ts`](../server/src/config/db.ts).

- **Singleton Connection Guard**: `connectDB()` caches an in-flight `connectingPromise` so concurrent incoming requests (e.g., on Vercel cold start) share a single `mongoose.connect()` call with `serverSelectionTimeoutMS: 15000`.
- **Default URI**: Falls back to `mongodb://127.0.0.1:27017/flipped_classroom` in local development. In production (`NODE_ENV=production`, `RENDER`, or `VERCEL`), a missing `MONGODB_URI` throws immediately and aborts startup.
- **Connection Modes (`DbMode`)** exposed via `GET /api/health`:

| `mode` | `persistent` | When Used |
| :--- | :---: | :--- |
| `remote` | `true` | `MONGODB_URI` uses `mongodb+srv://` or any non-localhost host (e.g., MongoDB Atlas). |
| `local` | `true` | `MONGODB_URI` targets `127.0.0.1`, `localhost`, `::1`, or `0.0.0.0`. |
| `memory` | `false` | Local MongoDB unreachable in non-production, or `ALLOW_MEMORY_DB=true` (starts `MongoMemoryServer`; data resets on restart). |
| `disconnected` | `false` | `mongoose.connection.readyState !== 1`. |

---

## 3. Collection Schemas

### 3.1 `User` ([`server/src/models/User.ts`](../server/src/models/User.ts))

| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `fullName` | `String` | Required, trimmed, max 100 chars | Display name across UI, materials, and comments. |
| `email` | `String` | Required, unique, trimmed, lowercase, regex `/^\S+@\S+\.\S+$/` | Controllers enforce `@gmail.com` on login and admin creation. |
| `passwordHash` | `String` | Required, minlength 6 | Bcrypt hash of `clientSha256 + PEPPER`. Excluded via `.select('-passwordHash')` on queries. |
| `role` | `String` | Enum `['student', 'teacher', 'admin']`, default `'student'` | Controls API and dashboard RBAC. |
| `avatar` | `String` | Default `''` | Preset ID from 32-item whitelist (e.g., `'fox'`, `'rocket'`); legacy Unsplash URLs exist in seeded data. |
| `bio` | `String` | Max 500 chars, default `''` | Displayed on lesson detail pages beneath teacher name. |
| `phone` | `String` | Default `''` | Stored via `PUT /api/auth/profile` (max 20 chars truncated in controller). |
| `isActive` | `Boolean` | Default `true` | When `false`, both `POST /api/auth/login` and `protect` middleware reject requests (`Đã khóa`). |
| `activationStatus` | `String` | Enum `['pending', 'active']`, default `'active'` | Set to `'pending'` (`Chờ kích hoạt`) on admin user creation / resend; flips automatically to `'active'` (`Hoạt động`) on first successful login. |
| `activatedAt` | `Date \| null` | Default `null` | Timestamp recorded when `activationStatus` transitions from `'pending'` to `'active'` on login. |
| `mustChangePassword` | `Boolean` | Default `false` | Set to `true` when provisioned or reset via welcome email; cleared automatically on `PUT /api/auth/change-password`. |
| `welcomeEmailSentAt` | `Date \| null` | Default `null` | Timestamp of the last successful welcome/activation email delivery. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Auto-managed. |

---

### 3.2 `Category` ([`server/src/models/Category.ts`](../server/src/models/Category.ts))

| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `name` | `String` | Required, unique, trimmed, max 100 chars | Vietnamese subject name (e.g., `Toán học`). |
| `slug` | `String` | Required, unique, lowercase, trimmed | Generated via `generateSlug(name)` (e.g., `toan-hoc`). |
| `description` | `String` | Max 300 chars, default `''` | Short subject overview. |
| `icon` | `String` | Default `'BookOpen'` | Lucide icon name (e.g., `Calculator`, `Atom`, `FlaskConical`). |
| `order` | `Number` | Default `0`, indexed `{ order: 1 }` | Sort priority in category listings. |
| `isActive` | `Boolean` | Default `true` | `GET /api/categories` returns only `isActive: true`. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Auto-managed. |

**Deletion Constraint**: `DELETE /api/categories/:id` refuses deletion (`400`) if any `StudyMaterial` references the category via `subjectId`.

---

### 3.3 `StudyMaterial` ([`server/src/models/StudyMaterial.ts`](../server/src/models/StudyMaterial.ts))

| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `title` | `String` | Required, trimmed, max 200 chars | Lesson headline. |
| `slug` | `String` | Required, unique, trimmed, lowercase | Auto-generated from `title` with `-1`, `-2`, ... collision suffixes. |
| `description` | `String` | Required, trimmed, max 1000 chars | Short summary shown on cards and lesson header. |
| `subjectId` | `ObjectId` | Required, ref `'Category'` | Subject classification. |
| `authorId` | `ObjectId` | Required, ref `'User'` | Creator (teacher or admin). Used for ownership RBAC. |
| `status` | `String` | Enum `['draft', 'published', 'unpublished']`, default `'draft'` | Only `'published'` is returned by student catalog/slug routes. |
| `coverImage` | `String` | Default `''` | Optional thumbnail image URL. |
| `educationalLevel` | `String` | Enum `['Lớp 10', 'Lớp 11', 'Lớp 12', 'Đại học', 'Chung']`, default `'Chung'` | Grade/level badge & filter. |
| `blocks` | `[ContentBlockSchema]` | Default `[]` | Embedded ordered multimedia cells (`_id: false`). |
| `viewCount` | `Number` | Default `0` | Atomically incremented (`$inc`) on `GET /api/materials/slug/:slug`. |
| `publishedAt` | `Date` | Optional | Set when created as `'published'` or transitioned to `'published'` for the first time. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Auto-managed. |

#### Embedded `ContentBlockSchema` (`_id: false`)

| Field | Type | Applies To | Description |
| :--- | :--- | :--- | :--- |
| `id` | `String` | All (required) | Client/server unique block key (e.g., `block_<timestamp>_<rand>`). |
| `type` | `String` | All (required) | Enum: `'rich_text'`, `'youtube'`, `'gdrive'`. |
| `order` | `Number` | All (default `0`) | Zero-based display order; sorted ascending on detail fetch. |
| `title` | `String` | All (default `''`) | Optional section heading rendered above the block. |
| `richTextHtml` | `String` | `rich_text` | HTML sanitized by `sanitizeRichText()`. |
| `youtubeUrl` | `String` | `youtube` | Raw YouTube URL provided by teacher. |
| `youtubeVideoId` | `String` | `youtube` | 11-char ID extracted by `extractYouTubeId()`. |
| `gdriveUrl` | `String` | `gdrive` | Shared Google Drive URL. |
| `gdriveFileId` | `String` | `gdrive` | File/folder ID extracted by `extractGDriveId()`. |
| `gdriveTitle` | `String` | `gdrive` | Display label for the Drive attachment card. |

#### Indexes on `StudyMaterial`
- `{ slug: 1 }` (unique)
- `{ subjectId: 1, status: 1 }`
- `{ authorId: 1 }`
- `{ title: 'text', description: 'text' }` (note: current search uses regex `$or` rather than `$text`)

---

### 3.4 `Comment` ([`server/src/models/Comment.ts`](../server/src/models/Comment.ts))

| Field | Type | Constraints / Default | Notes |
| :--- | :--- | :--- | :--- |
| `materialId` | `ObjectId` | Required, ref `'StudyMaterial'`, indexed | Lesson this comment belongs to. |
| `authorId` | `ObjectId` | Required, ref `'User'` | Comment author. |
| `parentId` | `ObjectId \| null` | Ref `'Comment'`, default `null`, indexed | `null` for level-1 questions; level-1 `_id` for level-2 replies. |
| `content` | `String` | Required, trimmed, max 2000 chars | Plain text (`whitespace-pre-wrap` on frontend). |
| `status` | `String` | Enum `['active', 'hidden', 'deleted']`, default `'active'` | `'deleted'` renders placeholder text to preserve thread continuity; `'hidden'` is excluded from reads. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true` | Auto-managed. |

#### Indexes on `Comment`
- `{ materialId: 1 }`
- `{ parentId: 1 }`
- `{ materialId: 1, parentId: 1, createdAt: -1 }`

---

## 4. Database Seeding ([`server/src/seeder.ts`](../server/src/seeder.ts))

### Startup & CLI Behavior
- **Automatic on standalone startup** (`server/src/index.ts`):
  1. Always calls `ensureSuperAdmin()` to guarantee the root admin exists without touching other records.
  2. Calls `seedData(false)` only if `shouldAutoSeed()` returns `true` (default: non-production + local/in-memory DB) **and** `User.countDocuments() <= 1`.
- **Manual CLI seed** (`cd server && npm run seed`): Runs `seedData(true)`, which clears `User` (except Super Admin), `Category`, and `StudyMaterial` before re-inserting sample records. Blocked on remote/production DBs unless `ALLOW_DESTRUCTIVE_SEED=true`.

### Seeded Records Summary
- **4 Users** (hashed with 2-layer SHA-256 + bcrypt/pepper):
  - Super Admin (`admin`): `hailua112003@gmail.com` (default seed password in `seeder.ts` — change in production!)
  - Teacher 1 (`teacher`): `thaynam.toan.fc@gmail.com` / `123456` — Thầy Nguyễn Hải Nam
  - Teacher 2 (`teacher`): `colien.ly.fc@gmail.com` / `123456` — Cô Trần Mỹ Liên
  - Student (`student`): `hocsinh.fc@gmail.com` / `123456` — Nguyễn Văn Minh
- **7 Categories**: `Toán học`, `Vật lý`, `Hóa học`, `Tiếng Anh`, `Tin học`, `Sinh học`, `Ngữ văn`.
- **3 Multi-Block Study Materials** (all `published`):
  1. *Giới thiệu về Giải tích và Bản chất của Đạo hàm* (Toán học, Lớp 12, 4 blocks)
  2. *Khảo sát Dao động Điều hòa và Con lắc Lò xo* (Vật lý, Lớp 12, 3 blocks)
  3. *Chuyên đề Câu Điều Kiện Toàn Diện (Conditionals Type 1, 2, 3 & Mixed)* (Tiếng Anh, Lớp 10, 3 blocks)
- **1 Sample 2-Tier Comment Thread** on the Calculus lesson (student question + teacher reply).

> **Note:** `seedData(true)` clears `User`, `Category`, and `StudyMaterial`, but does not currently call `Comment.deleteMany({})`. See [Code Audit](./code-audit.md) for tracked cleanup items.
