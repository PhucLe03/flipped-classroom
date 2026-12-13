# Implementation Plan: User Notification & Activation Email (Admin Add User)

Add automated Vietnamese welcome/notification emails when an Administrator creates a new user account from the Admin Dashboard (`/dashboard/quan-tri`). In **Phase 1**, the email delivers the user's **full name**, **Gmail login address**, **initial password**, and **login instructions** (including changing the password at `/tai-khoan`). The architecture is structured so **Phase 2** (first-time password reset / activation link) drops in later without rewriting the email transport or Admin UI flow.

---

## Confirmed Decisions

- **Initial Password Mode**: **Toggle** in the Add User modal letting the admin choose between **auto-generating** a secure initial password on the server (default ON) or **manually entering** one.
- **Email Provider**: **Google SMTP** (`smtp.gmail.com`) via `nodemailer` with a Gmail App Password (`EMAIL_PROVIDER=smtp`), plus a built-in `console` mode for local dev and automated tests.
- **Failure Handling & Resend**: **Always-available Resend button** on active non-Super-Admin user rows (`POST /api/admin/users/:id/resend-welcome`), plus a one-time copyable fallback credential banner if email delivery fails.

> **Google SMTP Setup Requirement**: The sender Gmail account must have **2-Step Verification** enabled and use a 16-character **Google App Password** as `SMTP_PASS` (regular account passwords are rejected by Google SMTP).

> **Hosting Network Note**: Some free-tier cloud hosts (including Render's free web service tier) restrict outbound SMTP ports (`25`/`465`/`587`). Keeping transport isolated inside `emailService.ts` allows testing Google SMTP immediately and swapping to an HTTPS email API later with zero controller/UI changes if port egress is blocked in production.

---

## Architectural Note: Client-Side Hashing

Currently, [`client/src/app/dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx) hashes `newUserPassword` with SHA-256 in the browser (`hashPasswordClient`) before calling `POST /api/admin/users`. Because SHA-256 is one-way, [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts) never receives the plaintext initial password.

- When **Auto-generate password** is enabled (default), the server generates the temporary password in memory, hashes it via `hashPasswordForStorage()` in [`server/src/utils/crypto.ts`](../server/src/utils/crypto.ts), and emails it directly — never storing plaintext in MongoDB.
- When **Manual password** is chosen with **Send email** checked, the frontend sends the initial password over HTTPS to `POST /api/admin/users` so the server can both hash and email it (`hashPasswordForStorage` already accepts plaintext and computes the SHA-256 + bcrypt layers server-side).
- When **Send email** is unchecked, the frontend continues pre-hashing with `hashPasswordClient()` for backwards compatibility.

---

## Flow Overview (Phase 1)

```mermaid
sequenceDiagram
    participant Admin as Admin Dashboard (/dashboard/quan-tri)
    participant API as Express (POST /api/admin/users)
    participant DB as MongoDB (User)
    participant SMTP as EmailService (Google SMTP / Console)
    participant User as New User (Gmail Inbox)

    Admin->>API: POST /api/admin/users { fullName, email, role, sendEmail, autoGeneratePassword, password? }
    alt autoGeneratePassword === true
        API->>API: generateInitialPassword(10)
    else Manual password
        API->>API: Validate password >= 6 chars (plaintext over HTTPS if sendEmail)
    end
    API->>API: hashPasswordForStorage(initPassword, email)
    API->>DB: User.create({ ..., passwordHash, mustChangePassword: true })
    DB-->>API: Saved user
    opt sendEmail === true
        API->>SMTP: sendEmail({ to, subject, html, text })
        SMTP-->>User: Branded Vietnamese HTML + Text email
        SMTP-->>API: { sent: true } or { sent: false, error }
        opt sent === true
            API->>DB: Update welcomeEmailSentAt = new Date()
        end
    end
    API-->>Admin: 201 { success, data: user, emailDelivery, generatedPassword? }
```

---

## Proposed Changes

### 1. Backend Email Infrastructure (`server/`)

#### Modify [`server/package.json`](../server/package.json)
- Add `nodemailer` to `dependencies` and `@types/nodemailer` to `devDependencies`.
- Add `"test:welcome-email": "tsx test-admin-welcome-email.ts"` to `scripts`.

#### New `server/src/services/emailService.ts`
- Clean transport abstraction supporting:
  - `smtp` (**Google SMTP** via `nodemailer.createTransport`):
    - Defaults to `host: 'smtp.gmail.com'`, `port: 465`, `secure: true` (configurable via `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` for `587`/STARTTLS).
    - Authenticates with `SMTP_USER` and `SMTP_PASS` (Google App Password).
    - Sets explicit timeouts (`connectionTimeout: 10000`, `greetingTimeout: 10000`, `socketTimeout: 15000`) so network issues never hang API requests.
    - Returns `{ sent: false, provider: 'smtp', error: '...' }` gracefully if `SMTP_USER`/`SMTP_PASS` are missing or SMTP fails.
  - `console` (default when `EMAIL_PROVIDER` is unset or `'console'`):
    - Logs a formatted email preview to stdout for local development.
    - Supports an in-memory captured outbox when `EMAIL_CAPTURE=true` for automated tests (plus an injectable failure hook for testing error paths).
- Export `sendEmail(payload)`, `getCapturedEmails()`, `clearCapturedEmails()`.

#### New `server/src/templates/welcomeEmail.ts`
- Export `renderWelcomeEmail({ fullName, email, role, initialPassword, loginUrl, profileUrl })` returning `{ subject, html, text }`.
- HTML-escape all interpolated values (`fullName`, `email`, `initialPassword`) to prevent HTML injection.
- Responsive Vietnamese HTML + plain-text template styled with the Yellow-Blue palette (`#006199` primary header & CTA button, `#8ACFF8` borders, `#FFD444` role highlight, `#F4EB6C` security notice box):
  - **Subject**: `[Học Liệu Số] Thông tin tài khoản đăng nhập Lớp Học Đảo Ngược`
  - Personalized greeting with **Full Name** and Vietnamese **Role** label (`Học sinh` / `Giáo viên` / `Quản trị viên`).
  - Credentials box containing **Địa chỉ Gmail** and **Mật khẩu khởi tạo**.
  - Primary **"Đăng nhập ngay"** button linking to `${APP_URL}/dang-nhap`.
  - Step-by-step login instructions: open link → log in with Gmail & initial password → go to **Cài đặt tài khoản (`/tai-khoan`)** to change password immediately.

#### New `server/src/utils/passwordGenerator.ts`
- Export `generateInitialPassword(length = 10): string` using `crypto.randomInt()` over an unambiguous alphanumeric + symbol alphabet (excluding `0/O`, `1/l/I`), guaranteeing at least one uppercase letter, lowercase letter, and digit.

#### Modify [`server/.env.example`](../server/.env.example)
- Document Google SMTP & email configuration variables:
  ```env
  # --- Email / Google SMTP configuration ---
  APP_URL=http://localhost:3000
  EMAIL_PROVIDER=console              # 'smtp' (Google SMTP) or 'console' (local dev/tests)
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=465                       # 465 (SSL) or 587 (STARTTLS)
  SMTP_SECURE=true                    # true for 465, false for 587
  SMTP_USER=your_sender@gmail.com
  SMTP_PASS=your_16_char_app_password
  EMAIL_FROM_NAME=Học Liệu Số - Flipped Classroom
  EMAIL_FROM=your_sender@gmail.com    # Optional; defaults to SMTP_USER
  ```

---

### 2. Backend User Model, Controller & Routes (`server/src/`)

#### Modify [`server/src/models/User.ts`](../server/src/models/User.ts)
- Add backwards-compatible optional fields to `IUser` and `UserSchema`:
  - `mustChangePassword: { type: Boolean, default: false }` — set to `true` when provisioned/reset with an initial password; cleared upon password change; reused by Phase 2.
  - `welcomeEmailSentAt: { type: Date, default: null }` — records timestamp of last successful welcome email delivery.

#### Modify [`server/src/controllers/authController.ts`](../server/src/controllers/authController.ts)
- In `changePassword`, set `user.mustChangePassword = false` when a user updates their password.

#### Modify [`server/src/controllers/adminController.ts`](../server/src/controllers/adminController.ts)
- Update `createUser`:
  - Accept `{ fullName, email, password, role, sendEmail = true, autoGeneratePassword = false }`.
  - If `autoGeneratePassword` is `true` (or `password` is empty while `sendEmail` is `true`), generate `initialPassword` via `generateInitialPassword()`.
  - Otherwise, require `password`; if `sendEmail` is `true`, reject a 64-char client-hash with `400` and validate `password.length >= 6`.
  - Hash via `hashPasswordForStorage(initialPassword, cleanEmail)` and create user with `mustChangePassword: true`.
  - If `sendEmail` is `true`, render `renderWelcomeEmail(...)` and send via `emailService.sendEmail(...)`. On success, persist `welcomeEmailSentAt = new Date()`.
  - Return HTTP `201`:
    ```json
    {
      "success": true,
      "message": "...",
      "data": { "id": "...", "fullName": "...", "email": "...", "role": "...", "isActive": true, "mustChangePassword": true, "welcomeEmailSentAt": "..." },
      "emailDelivery": { "attempted": true, "sent": true, "provider": "smtp", "error": null }
    }
    ```
    When `autoGeneratePassword === true` **and** `emailDelivery.sent === false`, also return `generatedPassword` once in the response as a manual handoff fallback for the admin.
- Add `resendWelcomeEmail` (`POST /api/admin/users/:id/resend-welcome`):
  - Reject Super Admin (`hailua112003@gmail.com`) and locked (`!user.isActive`) accounts with `400`.
  - Generate a fresh temporary password via `generateInitialPassword()`, update `user.passwordHash` and `user.mustChangePassword = true`, send the welcome email, update `user.welcomeEmailSentAt` on success, and return `{ success: true, message, emailDelivery, ...(sent ? {} : { generatedPassword }) }`.

#### Modify [`server/src/routes/adminRoutes.ts`](../server/src/routes/adminRoutes.ts)
- Register `router.post('/users/:id/resend-welcome', resendWelcomeEmail);` under the existing `admin` middleware guard.

---

### 3. Frontend Admin Dashboard (`client/`)

#### Modify [`client/src/types/index.ts`](../client/src/types/index.ts)
- Add `mustChangePassword?: boolean` and `welcomeEmailSentAt?: string | null` to `User`.
- Add `EmailDeliveryResult` type and optional `emailDelivery` / `generatedPassword` fields on `ApiResponse`.

#### Modify [`client/src/app/dashboard/quan-tri/page.tsx`](../client/src/app/dashboard/quan-tri/page.tsx)
- Update **Add User Modal** and `handleCreateUser`:
  - Add checkbox **"Gửi email thông báo & hướng dẫn đăng nhập cho người dùng"** (`sendWelcomeEmail`, default `true`).
  - Add toggle **"Tự động tạo mật khẩu khởi tạo an toàn"** (`autoGeneratePassword`, default `true`):
    - **ON**: hides manual password input and explains that the server will generate a secure initial password and email it to the user.
    - **OFF**: shows manual password field (`≥ 6` chars). Sends plaintext over HTTPS when `sendWelcomeEmail` is checked; pre-hashes with `hashPasswordClient()` when unchecked.
- **Delivery Feedback & Failure Fallback**:
  - Green alert when user created + email delivered.
  - Amber warning card when user created (or resend triggered) but email failed: shows delivery error message, a **copyable one-time fallback password** (when `generatedPassword` is returned) with a dismiss button, and a **"Thử gửi lại"** retry action.
- **Always-Available Resend Button in Users Table**:
  - Add a **"Gửi lại email hướng dẫn đăng nhập"** (`Mail` icon) button beside Edit/Delete on every non-Super-Admin row (disabled with tooltip if user is locked).
  - Prompts confirmation noting that a new temporary password will be generated and emailed, calls `POST /api/admin/users/:id/resend-welcome`, and displays delivery status or fallback banner.

---

### 4. Documentation & Phase 2 Readiness

- Update [`docs/api.md`](./api.md), [`docs/database.md`](./database.md), [`docs/frontend.md`](./frontend.md), and [`docs/setup-and-deployment.md`](./setup-and-deployment.md) once implemented.
- **Phase 2 Drop-In Path (First-Time Password Reset — Later)**:
  1. Add `activationTokenHash` and `activationExpiresAt` to `User`.
  2. Update `welcomeEmail.ts` to replace `initialPassword` with a one-time link `${APP_URL}/kich-hoat?token=...`.
  3. Add `POST /api/auth/activate` and `/kich-hoat` page where the user sets their own password via `hashPasswordClient`, clearing `mustChangePassword` and `activationTokenHash`.
  4. Keep `emailService.ts`, the Admin modal, and `POST /api/admin/users/:id/resend-welcome` structurally intact.

---

## Verification Plan

### Automated Tests
1. **New `server/test-admin-welcome-email.ts`** (`npm run test:welcome-email`):
   - Runs with `ALLOW_MEMORY_DB=true`, `EMAIL_PROVIDER=console`, `EMAIL_CAPTURE=true` against `http.createServer(app)`.
   - Verifies auto-generated password email + login, manual password email + login, `sendEmail: false` backwards compatibility, graceful SMTP failure fallback (`generatedPassword`), `resend-welcome` rotation & RBAC/Super-Admin guards, and HTML escaping.
2. **Existing Regression & Build Checks**:
   - `cd server && npm run build && npm run test:welcome-email && npm run test:admin-edit && npm run test:comments`
   - `cd client && npm run build`

### Manual Verification
1. Configure `server/.env` with `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER`, and a 16-character Google App Password in `SMTP_PASS`.
2. Start backend and frontend locally and create users via `/dashboard/quan-tri` with both toggle states (auto-generate ON and OFF).
3. Test the always-available **Resend** button on an active user row and confirm password rotation + fresh email arrival.
4. Follow the email CTA to `/dang-nhap` in an incognito browser, sign in, and change password at `/tai-khoan`.
5. Test failure fallback by temporarily setting an invalid `SMTP_PASS`.
