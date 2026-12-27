# Google OAuth 2.0 Setup & Production Deployment Guide for Reamora

This guide walks through configuring **Google OAuth 2.0** in Google Cloud Console and configuring **Reamora** (`apps/web` on Next.js/Vercel + `apps/api` on NestJS/Railway + Supabase PostgreSQL & Storage) for **local development** and **production**.

---

## Architecture Summary

Reamora uses a **server-side OAuth 2.0 Authorization Code + PKCE (`S256`) + OIDC `nonce`** flow in `apps/api` (`PORT=5000`, global prefix `/api/v1`, public `/health` endpoint):

1. User clicks **Continue with Google** on `/login` or `/signup` (`apps/web`).
2. Browser navigates to `GET <API_BASE>/auth/google`.
3. NestJS validates any allowlisted initiating origin (`FRONTEND_URL` / `WEB_URL`), generates cryptographic `state`, `nonce`, and PKCE `code_verifier`, stores the single-use transaction in PostgreSQL (`oauth_transactions`), sets an `HttpOnly` signed `reamora_oauth_state` cookie (`path=/api/v1/auth`), and redirects (`302`) to Google.
4. Google authenticates the user and redirects back to the **NestJS backend callback**:
   `GET <API_BASE>/auth/google/callback`
5. NestJS validates the CSRF state and single-use `oauth_transactions` record (preventing replay), exchanges the authorization code server-side using `GOOGLE_CLIENT_SECRET`, verifies the Google `id_token` signature, `iss`, `aud`, `exp`, `nonce`, and `email_verified === true`:
   - Matching Google user (`google_id` / `auth_identities`) -> logs in without duplicates and refreshes `last_login_at`.
   - Matching email without Google link -> issues a single-use password ownership verification challenge (`link_required=google`) so accounts are never auto-linked by email alone.
   - New user -> provisions the user cleanly and stores verified identity metadata.
6. NestJS creates a server-managed PostgreSQL session (`auth_sessions`), sets the `HttpOnly` `reamora_sid` cookie (preventing session fixation by revoking any previous cookie), and redirects (`302`) to `<FRONTEND_ORIGIN>/auth/callback?oauth=google&next=...`.
7. Frontend `/auth/callback` calls `GET /api/v1/auth/csrf` and `POST /api/v1/auth/google/session` (`credentials: "include"`), hydrates `/api/v1/auth/me`, and routes new users to `/onboarding` or returning users to `/home` (or `next`).
8. Tokens and secrets are never stored in browser `localStorage` or `sessionStorage`.

---

## Step-by-Step Google Cloud Console Setup

### 1. Open Google Cloud Console
Open [https://console.cloud.google.com/](https://console.cloud.google.com/) and sign in.

### 2. Create or Select a Project
1. Open the project dropdown in the top bar.
2. Select your Reamora project or click **New Project** (e.g., `Reamora`) -> **Create**.

### 3. Configure the OAuth Consent Screen
1. Open **APIs & Services -> OAuth consent screen** (or **Google Auth Platform -> Branding / Overview**).
2. Select **External** (unless internal to a single Google Workspace) and click **Create**.

### 4. Configure Application Branding & Scopes
- **App name:** `Reamora`
- **User support email:** `<YOUR_SUPPORT_EMAIL>`
- **App home page:**
  - Local client: `http://localhost:3000`
  - Production client: `https://<YOUR_FRONTEND_DOMAIN>`
- **Developer contact email:** `<YOUR_EMAIL>`
- **Scopes:** `openid`, `email`, `profile` (no sensitive or restricted scopes required).

### 5. Configure Authorized Domains & Test Users
- Add your production root domains under **Authorized domains** (e.g., `yourdomain.com`, or `vercel.app` / `up.railway.app` while using platform subdomains).
- While consent status is **Testing**, add test Gmail addresses under **Audience -> Test users**. Switch publishing status to **In production** before general launch.

### 6. Create Separate OAuth 2.0 Web Clients (Local & Production)
1. Go to **APIs & Services -> Credentials** (or **Google Auth Platform -> Clients**).
2. Click **+ Create Credentials -> OAuth client ID**.
3. Choose **Web application**. Create **two separate clients** so `localhost` URLs never exist on production credentials:
   - `Reamora Web Local`
   - `Reamora Web Production`

### 7. Authorized JavaScript Origins
- **Local Client:**
  - `http://localhost:3000`
  - `http://localhost:5000`
- **Production Client:**
  - `https://<YOUR_FRONTEND_DOMAIN>` (e.g., `https://reamora.vercel.app` or `https://app.yourdomain.com`)
  - `https://<YOUR_BACKEND_DOMAIN>` (e.g., `https://reamora-api.up.railway.app` or `https://api.yourdomain.com`)

### 8. Authorized Redirect URIs (Exact NestJS Backend Callback)
- **Local Client:**
  ```text
  http://localhost:5000/api/v1/auth/google/callback
  ```
- **Production Client (Railway / Custom API Domain):**
  ```text
  https://<YOUR_BACKEND_DOMAIN>/api/v1/auth/google/callback
  ```

> **Important:** Google must redirect to the **NestJS backend callback** (`/api/v1/auth/google/callback`), **not** the Next.js page (`/auth/callback`).

### 9. Copy Credentials & Keep Secrets Server-Side
Copy the generated **Client ID** (`...apps.googleusercontent.com`) and **Client Secret** (`GOCSPX-...`). Never expose `GOOGLE_CLIENT_SECRET` or `SESSION_SECRET` to `apps/web` or `NEXT_PUBLIC_*` variables.

---

## Local Development Configuration

Verified NestJS local defaults (`apps/api/src/main.ts` + `apps/api/src/app.setup.ts`):
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:5000` (API prefix `/api/v1`, healthcheck `/health`)
- Google Callback URI: `http://localhost:5000/api/v1/auth/google/callback`

### Backend (`apps/api/.env`)
```env
NODE_ENV=development
PORT=5000

FRONTEND_URL=http://localhost:3000
WEB_URL=http://localhost:3000
BACKEND_URL=http://localhost:5000

# Use Supabase Session Pooler (port 5432) when direct db.*.supabase.co (IPv6) is unreachable
DATABASE_URL="<YOUR_SUPABASE_SESSION_POOLER_URL>"
DIRECT_URL="<YOUR_SUPABASE_DIRECT_OR_SESSION_POOLER_URL>"

GOOGLE_CLIENT_ID="<YOUR_LOCAL_GOOGLE_CLIENT_ID>"
GOOGLE_CLIENT_SECRET="<YOUR_LOCAL_GOOGLE_CLIENT_SECRET>"
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback

# Generate with: openssl rand -hex 32 (minimum 32 characters)
SESSION_SECRET="<REPLACE_WITH_64_HEX_CHARACTER_SECRET>"
COOKIE_DOMAIN=
SESSION_TTL_DAYS=14
SESSION_IDLE_HOURS=168

# Required for Supabase Storage and email/password auth or account linking
SUPABASE_URL="https://<YOUR_PROJECT_REF>.supabase.co"
SUPABASE_ANON_KEY="<YOUR_SUPABASE_ANON_KEY>"
SUPABASE_SERVICE_ROLE_KEY="<YOUR_SUPABASE_SERVICE_ROLE_KEY>"
SUPABASE_JWT_SECRET="<YOUR_SUPABASE_JWT_SECRET>"
SUPABASE_STORAGE_BUCKET=reamora-storage
```

### Frontend (`apps/web/.env.local`)
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1

# Optional: only required for client-initiated password recovery links (/forgot-password, /reset-password)
NEXT_PUBLIC_SUPABASE_URL="https://<YOUR_PROJECT_REF>.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="<YOUR_SUPABASE_ANON_KEY>"
```

---

## Production Deployment: Railway (`apps/api`) + Vercel (`apps/web`) + Supabase

### Recommended Domain Setup vs Default Hosting Domains

1. **Best Practice — Custom Subdomains (Strongly Recommended):**
   - Vercel frontend: `https://app.yourdomain.com`
   - Railway backend: `https://api.yourdomain.com`
   - Set `COOKIE_DOMAIN=.yourdomain.com`
   - Because both apps share `.yourdomain.com`, Reamora sets first-party **`SameSite=Lax; Secure; HttpOnly`** cookies, which work across Chrome, Firefox, Edge, and **Safari (ITP)** without third-party cookie restrictions.
2. **Default Public Domains (`*.vercel.app` + `*.up.railway.app`):**
   - Leave `COOKIE_DOMAIN` **empty/unset**.
   - Reamora automatically detects different hostnames and sets **`SameSite=None; Secure; HttpOnly`** on `reamora_sid` and `reamora_oauth_state`.
   - Note: Safari ITP and strict third-party-cookie blocking modes can block `SameSite=None` cookies sent over cross-site `fetch()` requests from `*.vercel.app` to `*.up.railway.app`. Upgrade to custom subdomains under a shared root domain before public launch.

---

### Railway Instructions (`apps/api`)

1. Create a new Railway service connected to this repository (`apps/api` service root or monorepo install/build commands).
2. Recommended Railway Service Settings:
   - **Install Command:** `pnpm --dir apps/api install --frozen-lockfile` (`postinstall` runs `prisma generate`)
   - **Build Command:** `pnpm --dir apps/api run build`
   - **Pre-Deploy / Release Command:** `pnpm --dir apps/api run prisma:migrate:deploy`
   - **Start Command:** `pnpm --dir apps/api run start:prod` *(runs `node dist/main` using Railway runtime env vars; do NOT use `start`, which requires a local `.env` file)*
   - **Healthcheck Path:** `/health`
3. Set these **Railway Environment Variables**:

| Variable | Example / Required Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Required. Activates `trust proxy`, HTTPS enforcement, `Secure` cookies |
| `PORT` | `5000` (or Railway default) | Railway injects `PORT`; NestJS honors `process.env.PORT ?? 5000` |
| `FRONTEND_URL` | `https://app.yourdomain.com` | Exact HTTPS frontend origin(s), comma-separated; never `*` or trailing `/` |
| `WEB_URL` | `https://app.yourdomain.com` | Match `FRONTEND_URL` for strict CORS & origin allowlist |
| `BACKEND_URL` | `https://api.yourdomain.com` | Exact HTTPS Railway backend base URL (no `/api/v1`) |
| `GOOGLE_CLIENT_ID` | `<PROD_CLIENT_ID>` | From Google Cloud Console Production Web Client |
| `GOOGLE_CLIENT_SECRET` | `<PROD_CLIENT_SECRET>` | Server-only secret |
| `GOOGLE_CALLBACK_URL` | `https://api.yourdomain.com/api/v1/auth/google/callback` | Must match Google Cloud Console Authorized Redirect URI character-for-character |
| `SESSION_SECRET` | `<64_HEX_RANDOM_SECRET>` | Generate via `openssl rand -hex 32` (>= 32 chars) |
| `COOKIE_DOMAIN` | `.yourdomain.com` or blank | Set `.yourdomain.com` for shared root domain; leave blank for `*.vercel.app` + `*.up.railway.app` |
| `DATABASE_URL` | Supabase **Session Pooler** URI (`port 5432`) | Used at runtime by Prisma (`@prisma/adapter-pg`) |
| `DIRECT_URL` | Supabase Direct URI or **Session Pooler (`port 5432`)** | Used by `prisma.config.ts` (`prisma migrate deploy`). Use Session Pooler `5432` if direct `db.*.supabase.co` IPv6 is unreachable (`P1001`) |
| `SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | Backend Supabase project URL |
| `SUPABASE_ANON_KEY` | `<SUPABASE_ANON_KEY>` | Used server-side for password verification/login |
| `SUPABASE_SERVICE_ROLE_KEY` | `<SUPABASE_SERVICE_ROLE_KEY>` | Backend-only; never expose to Vercel |
| `SUPABASE_JWT_SECRET` | `<SUPABASE_JWT_SECRET>` | JWT fallback secret |
| `SUPABASE_STORAGE_BUCKET` | `reamora-storage` | Private storage bucket |
| `SARVAM_API_KEY` (+ Sarvam keys) | Required if narration/AI active | Server-only keys |

> **Important Startup Validation:** `apps/api/src/config/env.schema.ts` validates all critical auth/database variables at boot and will abort startup with an explicit error list if `NODE_ENV=production` still contains `http://` URLs, `localhost`, `*` CORS wildcards, invalid `COOKIE_DOMAIN` formatting, or a short `SESSION_SECRET`.

---

### Vercel Instructions (`apps/web`)

1. Create a Vercel project pointing Root Directory to `apps/web` (or configure monorepo build targeting `apps/web`).
2. Add **Vercel Environment Variables** (for **Production** and **Preview** scopes as appropriate):

| Variable | Example / Required Value | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.yourdomain.com/api/v1` | Must include `/api/v1` and match the Railway public/custom domain |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | Optional; only for forgot/reset password flow (`persistSession: false`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `<SUPABASE_ANON_KEY>` | Optional; public anon key only |

3. **Multi-Origin / Vercel Preview Support:**
   - If testing Vercel Preview deployments against the Railway API, add each preview origin (`https://<preview-url>.vercel.app`) to `FRONTEND_URL` and `WEB_URL` on Railway (comma-separated, no wildcard `*`).
   - Reamora validates the initiating frontend origin against `getAllowedCorsOrigins()` and stores it in the HMAC-signed OAuth state so users return to the exact preview/production frontend origin after Google Sign-In.
4. **Security Rule:** Never add `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `DATABASE_URL`, `DIRECT_URL`, or `SUPABASE_SERVICE_ROLE_KEY` to Vercel environment variables.

---

## Running Locally & Testing

### 1. Database Migration & Build Verification
```bash
# Validate Prisma schema and deploy pending migrations
pnpm --dir apps/api run prisma:validate
pnpm --dir apps/api run prisma:migrate:deploy
pnpm --dir apps/api run prisma:generate

# Run backend tests, E2E suite, lint, and production build
pnpm --dir apps/api run test
pnpm --dir apps/api run test:e2e
pnpm --dir apps/api run lint
pnpm --dir apps/api run build

# Run frontend typecheck, lint, tests, and production build
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web run test
npm --prefix apps/web run build
```

### 2. Start Development Servers
```bash
# Terminal 1 — NestJS API (http://localhost:5000, prefix /api/v1)
pnpm --dir apps/api run start:dev

# Terminal 2 — Next.js Frontend (http://localhost:3000)
pnpm --dir apps/web run dev
```

### 3. End-to-End Verification Checklist
1. **New user registration (`Continue with Google`)**:
   - Visit `/login` or `/signup`, click **Continue with Google**, verify redirect to Google, approve consent.
   - Confirm landing on `/auth/callback` -> automatic redirect to `/onboarding`, row created in `users`, `auth_identities` (`provider='google'`), and `auth_sessions`, and **zero tokens in `localStorage`/`sessionStorage`**.
2. **Existing user login & duplicate prevention**:
   - Sign out and sign back in with the same Google account -> routes to `/home`, no duplicate `users` row, `last_login_at` updated.
3. **Persistence on refresh (`F5`)**:
   - Reload `/home` or `/library`; verify `/api/v1/auth/me` restores the session and user stays signed in.
4. **Protected routes & API authorization**:
   - In an Incognito window (signed out), visiting `/home`, `/library`, `/profile`, `/settings`, `/onboarding`, or `/player/...` redirects to `/login?next=...`.
   - Unauthenticated `GET /api/v1/books` returns `401 Unauthorized`.
   - Accessing another user's `bookId` returns `404` / `403`.
5. **Cancelled & invalid OAuth flows**:
   - Cancel Google consent -> redirects to `/login?error=google_cancelled` with friendly message.
   - Hit callback with forged/replayed `state` -> redirects to `/login?error=oauth_state_invalid` or `oauth_code_replayed`.
6. **Account linking safety**:
   - Sign up via Email/Password, then sign in with Google using the same email -> redirects to `/login?link_required=google` requiring existing password ownership before linking `google_id`.
7. **Logout & expired sessions**:
   - Click **Sign out** -> `POST /api/v1/auth/logout` revokes `auth_sessions`, clears `HttpOnly` cookies, and blocks protected routes/APIs immediately.

---

## Common Authentication Errors & Solutions

| Error / Symptom | Likely Cause | Fix |
|---|---|---|
| Google displays `Error 400: redirect_uri_mismatch` | `GOOGLE_CALLBACK_URL` or Authorized Redirect URI in Google Cloud Console does not match character-for-character. | Verify Google Cloud Console has exact `http://localhost:5000/api/v1/auth/google/callback` (local) or `https://<BACKEND_DOMAIN>/api/v1/auth/google/callback` (prod), matching `GOOGLE_CALLBACK_URL` in `apps/api` with no trailing slash. |
| Redirected to `/login?error=GOOGLE_OAUTH_NOT_CONFIGURED` | `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` missing/empty in `apps/api`. | Set both in `apps/api/.env` or Railway variables and restart the API server. |
| `401 NO_ACTIVE_SESSION` on `/auth/callback` in Safari / Incognito | Frontend (`*.vercel.app`) and backend (`*.up.railway.app`) are on separate sites so browser blocked third-party `SameSite=None` cookies, OR `COOKIE_DOMAIN` was set to the wrong domain. | Use custom subdomains (`app.yourdomain.com` + `api.yourdomain.com`) with `COOKIE_DOMAIN=.yourdomain.com`, OR verify `COOKIE_DOMAIN` is blank when using `*.vercel.app` + `*.up.railway.app`. |
| `403 CSRF_TOKEN_INVALID` or `CSRF_ORIGIN_MISMATCH` | Browser origin is not listed in `FRONTEND_URL`/`WEB_URL`, OR `Access-Control-Expose-Headers: X-CSRF-Token` is stripped by an external proxy. | Ensure exact `https://...` origin (no trailing slash) is in `FRONTEND_URL` / `WEB_URL` on Railway and any custom CDN/proxy forwards `X-CSRF-Token`. |
| CORS error (`No 'Access-Control-Allow-Origin' header`) | Mismatched origin, trailing slash in env var, HTTP vs HTTPS mismatch, or wrong `NEXT_PUBLIC_API_URL`. | Ensure `NEXT_PUBLIC_API_URL` includes `/api/v1` and `FRONTEND_URL`/`WEB_URL` matches the browser's exact origin (`scheme://host[:port]`). |
| Redirected to `/login?error=oauth_state_invalid` or `oauth_code_replayed` | User reused an old callback URL, browser blocked `reamora_oauth_state` cookie (`path=/api/v1/auth`), or transaction expired (>10 min). | Start a fresh login from `/login`. Verify system clock accuracy and HTTPS on Railway. |
| Redirected to `/login?error=google_email_unverified` | Google account ID token returned `email_verified: false`. | Sign in using a Google account with a verified email address. |
| Redirected to `/login?link_required=google` | Email already belongs to an email/password Reamora account without this `google_id`. | Enter the existing account's password on the verification prompt to link Google safely. |
| `Prisma Error P1001` or `P1000` during `prisma migrate deploy` | `DIRECT_URL` points to an IPv6-only `db.<ref>.supabase.co:5432` host unreachable from Railway/local IPv4, or `DIRECT_URL` credentials differ from `DATABASE_URL`. | Copy the Supabase **Session Pooler (`port 5432`)** connection string into both `DATABASE_URL` and `DIRECT_URL` (avoid port `6543` transaction pooler for migrations). |
| NestJS startup crash `Invalid Reamora API environment configuration` | Missing required var (`SESSION_SECRET < 32`, missing Google creds) or `http://`/`localhost` used with `NODE_ENV=production`. | Check startup log lines, fix the listed env vars in Railway/`.env`, and ensure `https://` is used in production. |
