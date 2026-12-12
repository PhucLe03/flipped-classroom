# Authentication, Authorization (RBAC) & Security Model

This document explains how **Học Liệu Số** handles user identity, password cryptography, role-based access control, content sanitization, and known security hardening tasks.

---

## 1. Account & Access Policy

- **Closed Ecosystem (Admin-Only Provisioning)**: Public self-registration (`POST /api/auth/register`) is disabled and returns `403`. All Student, Teacher, and Admin accounts are created by an Administrator via `POST /api/admin/users` (or bootstrapped by `seeder.ts`).
- **Gmail-Only Identity**: Both login (`POST /api/auth/login`) and admin user creation (`POST /api/admin/users`) enforce addresses ending in `@gmail.com` (lowercased and trimmed).
- **Account Activation Control**: Setting `User.isActive = false` immediately blocks both login (`403`) and existing JWT sessions (`401` in `protect` middleware).

---

## 2. Two-Layer Password Hashing Flow

To avoid sending raw plaintext passwords across the network even before TLS termination and to add defense-in-depth at rest, passwords pass through two hashing stages ([`client/src/lib/crypto.ts`](../client/src/lib/crypto.ts) and [`server/src/utils/crypto.ts`](../server/src/utils/crypto.ts)):

```mermaid
sequenceDiagram
    participant Browser as Browser (client/src/lib/crypto.ts)
    participant API as Express Auth Controller
    participant Crypto as Server Crypto (server/src/utils/crypto.ts)
    participant DB as MongoDB (User.passwordHash)

    Browser->>Browser: cleanEmail = email.toLowerCase().trim()
    Browser->>Browser: clientHash = SHA-256(password + ":" + cleanEmail)
    Browser->>API: POST /api/auth/login { email, password: clientHash }
    API->>DB: User.findOne({ email: cleanEmail })
    DB-->>API: user (with passwordHash)
    API->>Crypto: verifyPassword(clientHash, user.passwordHash, cleanEmail)
    Crypto->>Crypto: 1) bcrypt.compare(clientHash + PEPPER, storedHash)
    Crypto->>Crypto: 2) Fallback: bcrypt.compare(clientHash, storedHash)
    Crypto->>Crypto: 3) Fallback: bcrypt.compare(rawInput, storedHash)
    Crypto-->>API: boolean
    API-->>Browser: 200 { token: JWT(id, role, 7d), user }
```

### Server Storage & Compatibility
- When storing a password (`hashPasswordForStorage`), the server detects whether the input is already a 64-char hex SHA-256 client hash; if plaintext is supplied (e.g., from CLI seeder or direct API call), it computes the same `SHA-256("${plain}:${cleanEmail}")` server-side first.
- It then generates a bcrypt salt (cost `10`) and runs `bcrypt.hash(clientHash + PEPPER, salt)`.

> **Important Cryptographic Caveat**: `clientHash` is 64 ASCII bytes and the default `PEPPER` is 36 bytes (`100` bytes total). Because `bcryptjs` truncates inputs at **72 bytes**, only the first 8 characters of `PEPPER` participate in the bcrypt hash. See [Code Audit §2](./code-audit.md#2-p0--security-findings) for the recommended HMAC-SHA256 fix.

---

## 3. JWT Session Lifecycle

- **Signing** ([`authController.ts`](../server/src/controllers/authController.ts#L9-L15)): Signs payload `{ id: user._id, role: user.role }` with `process.env.JWT_SECRET` (fallback hardcoded string in dev) and `expiresIn: '7d'`.
- **Storage** ([`AuthContext.tsx`](../client/src/context/AuthContext.tsx)): Stored in browser `localStorage` under `fc_token` (token) and `fc_user` (cached profile).
- **Verification** ([`server/src/middlewares/auth.ts`](../server/src/middlewares/auth.ts)):
  1. `protect` parses `Authorization: Bearer <token>`, verifies the signature, and **queries MongoDB on every request** (`User.findById(decoded.id).select('-passwordHash')`).
  2. Rejects with `401` if the user no longer exists or `user.isActive === false`.
  3. Attaches the live `IUser` document to `req.user` (so role changes and account locks take effect immediately without waiting for JWT expiry).
  4. `requireRole(...roles)` checks `roles.includes(req.user.role)` and returns `403` otherwise.

---

## 4. Role-Based Access Control (RBAC) Matrix

Below is the **actual enforced behavior** across Express middlewares and controllers:

| Capability / Endpoint | Guest | Student | Teacher | Admin | Enforcement Layer |
| :--- | :---: | :---: | :---: | :---: | :--- |
| View home, `/mon-hoc`, `/gioi-thieu`, `GET /api/categories` | ✓ | ✓ | ✓ | ✓ | Public routes |
| Browse & search materials (`GET /api/materials`, `/slug/:slug`) | ✗ | ✓ | ✓ | ✓ | `protect` + `<ProtectedRoute>` |
| Read lesson comments (`GET /api/comments/materials/:id`) | ✓ *(gap)* | ✓ | ✓ | ✓ | Currently unprotected (see [Code Audit](./code-audit.md)) |
| Post root comments & replies (`POST /api/comments/...`) | ✗ | ✓ | ✓ | ✓ | `protect` |
| Delete own comment (`DELETE /api/comments/:id`) | ✗ | Own only | Own only | Own only | `protect` + `isAuthor` check |
| Edit own profile & password (`/tai-khoan`, `/api/auth/profile`, `/change-password`) | ✗ | ✓ | ✓ | ✓ | `protect` |
| Create study material (`POST /api/materials`) | ✗ | ✗ | ✓ | ✓ | `protect` + `requireRole('teacher', 'admin')` |
| View own dashboard & drafts (`GET /api/materials/teacher/mine`) | ✗ | ✗ | ✓ | ✓ | `protect` + `requireRole('teacher', 'admin')` |
| Edit / delete own material (`GET/PUT/DELETE /api/materials/:id`) | ✗ | ✗ | Own only | Any | Controller ownership check (`authorId === req.user._id` or `admin`) |
| Manage all materials (`GET /api/admin/materials`, `PUT/DELETE /api/materials/:id`) | ✗ | ✗ | ✗ | ✓ | `requireRole('admin')` |
| Manage users (`GET/POST/PUT/PATCH/DELETE /api/admin/users`) | ✗ | ✗ | ✗ | ✓ | `router.use(protect, requireRole('admin'))` |
| Manage categories (`POST/PUT/DELETE /api/categories`) | ✗ | ✗ | ✗ | ✓ | `protect` + `requireRole('admin')` |
| View platform stats (`GET /api/admin/stats`) | ✗ | ✗ | ✗ | ✓ | `requireRole('admin')` |

---

## 5. Content Security & Sanitization

- **HTTP Security Headers**: `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })` is applied globally in [`server/src/index.ts`](../server/src/index.ts).
- **Rich Text XSS Protection**: [`sanitizeRichText()`](../server/src/utils/parsers.ts#L40-L66) sanitizes all `rich_text` blocks on `POST` and `PUT` before saving to MongoDB:
  - **Allowed tags**: `h1–h6`, `p`, `br`, `hr`, `strong`, `b`, `em`, `i`, `u`, `s`, `strike`, `ul`, `ol`, `li`, `blockquote`, `code`, `pre`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `a`, `span`, `div`, `img`.
  - **Allowed schemes**: `http`, `https`, `mailto` (blocks `javascript:` URIs).
  - **Link hardening**: All `<a>` tags are transformed to include `target="_blank" rel="noopener noreferrer"`.
  - **Known gap**: `'*': ['class', 'style']` permits arbitrary inline CSS; restrict `allowedStyles` in a future hardening pass.
- **Avatar Whitelisting**: `PUT /api/auth/profile` rejects any avatar string outside the 32 preset IDs (or empty string), preventing arbitrary URL injection or oversized base64 payloads.
- **Profile Display Name Validation**: `fullName` must be 2–100 chars and may not contain `<` or `>`.
- **Super Admin Protection**: `PUT /api/admin/users/:id` and `DELETE /api/admin/users/:id` refuse role demotion, deactivation, or deletion of the designated root admin email (`hailua112003@gmail.com`). *(Legacy `PATCH /users/:id/role` and `PATCH /users/:id/status` still need the same guard — see [Code Audit](./code-audit.md).)*

---

## 6. Hardening Checklist for Production

Before deploying to a public or institutional environment, review the P0 items in [Code Audit & Backlog](./code-audit.md):
1. Fix the CORS callback fallback in `server/src/index.ts` so unauthorized origins are rejected instead of returning `callback(null, true)`.
2. Require strong `JWT_SECRET`, `PASSWORD_PEPPER`, and `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` environment variables with no hardcoded fallbacks in production.
3. Replace `bcrypt(clientHash + PEPPER)` with an HMAC-SHA256 pre-hash (or ≤72-byte input) with migration fallback.
4. Add `protect` middleware to `GET /api/comments/materials/:materialId` and omit user `email` from non-admin API responses.
5. Add rate limiting (e.g., `express-rate-limit`) on `/api/auth/login` and escape regex characters in search queries.
6. Validate `?redirect=` on `/dang-nhap` to prevent open redirects.
