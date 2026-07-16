# Plan: Make "Forgot Password" work on login.html

## Context
The user wants a full password-reset flow:
1. On login.html, clicking **"Forgot password?"** opens a modal prompting for email.
2. User submits → receives an email with a **"Reset Password" button**.
3. Clicking that button opens a modal with **"New Password"** and **"Confirm Password"** fields → submit resets the password.

### Current state (verified)
- `client/public/login.html`: "Forgot password?" is a dead `href="#"` link (line 139); **no modal exists**.
- `server/controllers/authController.js`: has `changePassword` (authenticated), but **no** forgot/reset endpoints. `verifications`/`users` tables via Supabase admin.
- `server/routes/auth.routes.js`: no reset/forgot routes.
- `server/services/mailerService.js`: `sendMail({ to, subject, templateName, context })` using `{{key}}` placeholders — reuses existing `sendMail`.
- `server/templates/reset-password.html`: **empty (0 bytes)** — needs real HTML with a "Reset Password" button linking to `{{resetUrl}}`.
- Supabase client (`server/config/supabaseAdmin.js`) exposes `supabaseAdmin.auth.admin.*` and `supabase.auth.*` — so `generateLink` / `resetPasswordForEmail` / `updateUserById` are available for a standard Supabase Auth reset flow.

Design choice: use **Supabase Auth's built-in password reset** (admin `generateLink({ type: 'recovery', ... })` or client `resetPasswordForEmail`) to avoid building a custom token store. The email button links back into the app at `?token=...&type=recovery` (or `/reset-password.html?token=...`), where the new/confirm modal reads the token and resets.

## Tasks

### Task 1 — Backend: forgot-password + reset-password endpoints
**`server/controllers/authController.js`** add two functions:
- `forgotPassword(req, res)`:
  - Read `email` from body; 400 if missing.
  - Look up user in `users` table (by `email`) to confirm existence (404 if not).
  - Generate reset link via `supabaseAdmin.auth.admin.generateLink({ type: 'recovery', email })` (or `supabase.auth.resetPasswordForEmail(email, { redirectTo: '<BASE_URL>/reset-password.html' })` — pick one approach consistently).
  - Send email using existing `sendMail` with `templateName: 'reset-password'` and `context: { name, email, resetUrl }` where `resetUrl` is the generated link (or the verify-style redirect URL containing the recovery token).
  - Return generic success (avoid leaking whether email exists: still 200/ok message).
- `resetPassword(req, res)`:
  - Read `token` + `new_password` + `confirm_password` from body; 400 if missing; 400 if passwords mismatch; 400 if `new_password.length < 8`.
  - Use `supabaseAdmin.auth.admin.updateUserById(userId, { password: new_password })` after resolving `userId` from `token` (`supabaseAdmin.auth.admin.getUserByToken?` / `supabase.auth.getUser(token)` — verify exact method available and use it). If unclear, use the `verifyEmail`-style `?token` flow handled server-side instead (see Task 3 alt).
  - Return success message.
- Export both in `module.exports`.

**`server/routes/auth.routes.js`** add:
- `router.post('/forgot-password', forgotPassword);`
- `router.post('/reset-password', resetPassword);`

### Task 2 — Email template
**`server/templates/reset-password.html`**: replace the empty file with proper HTML (mirror `verify-email.html` styling) containing a **"Reset Password"** button: `<a href="{{resetUrl}}" class="btn-verify">Reset Password</a>` and `{{name}}` / `{{email}}` / `{{year}}` placeholders.

### Task 3 — Frontend: login.html modals + wiring
**`client/public/login.html`**:
- Change the "Forgot password?" link to `type="button"` with `id="forgot-password-link"` (no longer `href="#"`).
- Add a **"Forgot Password" modal** (hidden by default, `id="forgot-password-modal"`) containing an email input (`id="reset-email"`) and a "Send Reset Link" button (`id="send-reset-btn"`). Include a small error/success message area. Mirror the modal style used elsewhere (overlay + centered card).
- Add a **"Reset Password" modal** (`id="reset-password-modal"`) with `new_password` + `confirm_password` inputs (`id="new-password"`, `id="confirm-password"`), a "Reset Password" submit button (`id="reset-submit-btn"`), and a message area. This modal is opened when the page loads with a `?token=...` (recovery) query param.
- Add `<script src="../src/js/forgot-password.js"></script>` before `login.js`.

**`client/src/js/forgot-password.js`** (new, self-contained like `email-verified-modal.js`):
- On `forgot-password-link` click → open forgot modal; clear fields/messages.
- `sendResetLink()`: POST `/api/auth/forgot-password` with `{ email }`; on success show inline success ("Check your email"); on error show inline error.
- On `DOMContentLoaded`: if `URLSearchParams` has `token` (recovery) → open reset modal and stash token.
- `submitReset()`: validate match + length; POST `/api/auth/reset-password` with `{ token, new_password, confirm_password }`; on success show success and redirect to `login.html` after a short delay; on error show inline error.

### Task 4 — Validation
- `node -e "require('./server/controllers/authController')"` to confirm no syntax/export errors.
- Manual: open login.html → click "Forgot password?" → enter email → receive reset email → click "Reset Password" → enter new/confirm → password updated; login with new password succeeds.

## Notes / Risks
- **Supabase method names**: confirm exact API before coding (`generateLink` vs `resetPasswordForEmail`; `getUserByToken` vs `auth.getUser(token)`; `updateUserById`). If admin token-resolution isn't available, fall back to handling the recovery link server-side via a `GET /api/auth/reset-password?token=` that returns a page/token-validation, then POST resets. Keep whichever approach the Supabase SDK version supports.
- Reuse existing `sendMail`/`mailerService` so no new SMTP setup needed.
- Return generic success from `forgotPassword` regardless of whether the email exists (security: don't reveal account existence).
- Reset token must be short-lived; rely on Supabase's OOB/recovery token (it is single-use and time-limited).
