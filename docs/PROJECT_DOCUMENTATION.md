# Community Health Workers Toolkit (CHW Toolkit) — Complete Technical Documentation

> **Institution:** Angadi Institute of Technology and Management, Belagavi  
> **Live Deployment:** `https://chw-major-project.vercel.app`  
> **Verification Standard:** Every architectural claim, function name, threshold, database table, and gap in this document is verified directly from the source code in `e:\chw-major-project`. Features that are simulated, partial, or demo-only are explicitly marked as such.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Project Structure](#2-project-structure)
3. [Technology Stack, Where Each Is Used and Why](#3-technology-stack-where-each-is-used-and-why)
4. [Authentication and Roles](#4-authentication-and-roles)
5. [The Portals](#5-the-portals)
6. [Clinical Decision Support / Prediction Engine](#6-clinical-decision-support--prediction-engine)
7. [Guided Screening Wizard and Vitals Entry](#7-guided-screening-wizard-and-vitals-entry)
8. [ThinkLets Counselling](#8-thinklets-counselling)
9. [The Chatbot](#9-the-chatbot)
10. [Translation / Multilingual System](#10-translation--multilingual-system)
11. [Database (Cloud PostgreSQL & Local IndexedDB)](#11-database-cloud-postgresql--local-indexeddb)
12. [Offline-First, Sync and Encryption](#12-offline-first-sync-and-encryption)
13. [Notifications, Referrals, Follow-Ups, Medication, Inventory, Vaccination](#13-notifications-referrals-follow-ups-medication-inventory-vaccination)
14. [Exports and Interoperability](#14-exports-and-interoperability)
15. [Security](#15-security)
16. [Testing and Quality](#16-testing-and-quality)
17. [Build, Deployment and Configuration](#17-build-deployment-and-configuration)
18. [Data Flow Summary](#18-data-flow-summary)
19. [Honest Gap List](#19-honest-gap-list)
20. [Viva Preparation (25 Examiner Questions & Answers)](#20-viva-preparation-25-examiner-questions--answers)

---

## 1. Project Overview

### What It Does
The **Community Health Workers Toolkit (CHW Toolkit)** is an offline-first Progressive Web Application (PWA) built with React 19, Vite 8, Dexie (IndexedDB), Supabase (PostgreSQL + Auth), Vercel Serverless Functions, and the Google Gemini API. It supports frontline community screening, risk stratification, structured patient counselling, referral coordination, and longitudinal chronic-care tracking for **Type 2 Diabetes** and **Hypertension** across four languages (**English, Hindi, Kannada, and Marathi**).

### Target Users (5 Roles)
1. **CHW (ASHA / ANM Field Worker):** Registers community patients, captures vitals (including voice-dictated BP/glucose), runs the 7-step Guided Screening Wizard, delivers ThinkLets audio counselling, tracks medication adherence, creates hospital referrals, works offline, and syncs updates when online.
2. **Doctor (Medical Officer):** Reviews incoming hospital referrals in a triage queue (`Pending` -> `Approved` / `Declined`), adds clinical notes, views referred patients' longitudinal visit history, and prescribes/updates medications.
3. **Patient:** Views their personal health passport (latest BP, blood glucose, BMI, risk tier), toggles daily medication taken status, views upcoming follow-ups, triggers an SOS notice, opens the AI Health Assistant, and tests a simulated prescription scanner tab.
4. **Supervisor:** Monitors cohort-wide risk distribution, views CHW caseload cards, exports filtered population reports (CSV/PDF), and reviews/approves staff accounts.
5. **Admin:** Manages staff roles and account statuses (`approved`, `pending`, `suspended`, `rejected`), tests live Gemini API connectivity (`/api/health?deep=1`), runs the Clinical Scoring Engine Verification Lab (`PredictionTestLab`), manages the hospital facility directory, adjusts UI CDSS threshold sliders, exports HL7 FHIR R4 JSON bundles, and inspects audit logs.

### What Is Real vs. Demo / Simulated (Important for Viva)
- **Real Cloud & Offline Persistence:** Real users authenticate against **Supabase Auth**, have server-side **PostgreSQL Row Level Security (RLS)** enforced on `profiles`, `patients`, `visits`, `referrals`, `prescriptions`, `counselling_sessions`, `chat_logs`, and `audit_logs`, and store offline mutations in **Dexie IndexedDB (`CHWToolkitDB`)** with bidirectional sync (`src/lib/sync/syncEngine.js`).
- **Real AI Chatbot & Safety Engine:** `POST /api/chat` (`api/chat.js`) runs a deterministic 4-language emergency red-flag detector (`src/lib/chat/redFlagDetector.js`) before calling Google Gemini via SSE streaming or JSON.
- **Demo Mode (`VITE_DEMO_MODE=true`):** Enables 5 one-click demo personas (`RAW_DEMO_CREDENTIALS` in `src/lib/auth.js`), isolated in a separate IndexedDB database (`CHWToolkitDB_demo`) that **never syncs to Supabase** (`syncEngine.js:92`), with a persistent `"DEMO MODE"` banner and a `"Reset Demo Data"` action (`resetDemoData()` in `src/lib/db/dexieDb.js`). When built with `VITE_DEMO_MODE=false`, Rollup tree-shakes `RAW_DEMO_CREDENTIALS` out of the production bundle (`src/lib/auth.js:71-124`).
- **Auto-Approval Evolution (Important History):** An early migration (`20261104010000_auth_auto_confirm_and_approval.sql`) temporarily auto-confirmed emails and auto-approved all roles for testing. **Subsequent migrations** (`20261105000000_auth_signup_policy.sql`, `20261113000000_auth_self_heal_and_resilience.sql`, `20261129000000_validate_signup_role.sql`) **reverted that** and restored strict lifecycle rules: `patient` signups are `'approved'` immediately, whereas `chw`, `doctor`, and `supervisor` signups are forced to `'pending'` until approved by an admin/supervisor. (`api/register.js` can still auto-confirm email if `SUPABASE_SERVICE_ROLE_KEY` is configured on Vercel, while the DB trigger still controls `status`.)
- **Known Limits an Examiner Should Know:**
  1. The Clinical Decision Support Engine (`src/utils/predictionEngine.js`) is **deterministic and rule/formula-based**—no ML model is trained on a clinical dataset.
  2. The Patient Portal's "Prescription Digitizer (OCR)" (`PatientPortal.jsx:91-105`) is a **1.2-second simulated demo** returning hardcoded medicines, not real OCR.
  3. `abha_id` exists in the `patients` table (`20261028000000_init_chw_schema.sql:89`) and data mapper (`patients.js:90`), but there is **no live ABDM/NHA API integration**.
  4. Inventory (`inventory.js`) and Vaccinations (`vaccinations.js`) have DB tables and data-access helpers, but **no dedicated management UI** in the portals.
  5. Client-side AES-GCM encryption (`src/lib/crypto/encryption.js`) protects `phone` and `address` in IndexedDB using a key derived from `localStorage` device salt + `user.id` (not a user-entered secret PIN/passphrase).

---

## 2. Project Structure

```text
e:\chw-major-project\
├── index.html                  # HTML5 shell, #root mount, Google Fonts preconnect
├── package.json                # Dependencies and npm scripts (dev, prebuild, build, lint, test, test:ui, check:i18n)
├── vite.config.js              # Vite 8 + React plugin + /api/chat dev middleware + Workbox PWA config
├── vercel.json                 # Vercel serverless timeout (300s), CSP/HSTS security headers, SPA rewrites
├── playwright.config.js        # Playwright Chromium visual/responsive test configuration
├── eslint.config.js            # ESLint flat config (React Hooks + Refresh rules)
├── .env.example                # Documented env vars for Supabase, Demo Mode, Gemini, Service Role
├── api/                        # Vercel Serverless Functions (Node.js)
│   ├── chat.js                 # POST /api/chat (auth, rate limit, red-flag detector, Gemini SSE/JSON proxy)
│   ├── health.js               # GET /api/health & ?deep=1 live Gemini connectivity probe
│   └── register.js             # POST /api/register server-side signup helper
├── public/                     # Static PWA assets (icons, favicon, notification-sw.js)
├── scripts/                    # Build-time & admin CLI scripts (check-env.mjs, check-i18n.js, seed-users.js)
├── supabase/
│   ├── migrations/             # 7 ordered PostgreSQL migrations (schema, RLS, triggers, hardening)
│   └── seed.sql                # Sample SQL seed records
├── ui-tests/                   # Playwright E2E responsive & i18n matrix tests
└── src/
    ├── main.jsx                # React bootstrap, @fontsource regional fonts, PWA registration
    ├── App.jsx                 # Root state, lazy portal routing, session restore, sync & notifications
    ├── index.css               # Design-system tokens (light/dark, spacing, 48px targets, Kannada/Devanagari typography)
    ├── components/
    │   ├── admin/              # AdminPortal.jsx, PredictionTestLab.jsx
    │   ├── auth/               # SignInPage.jsx, RoleGuard.jsx
    │   ├── chat/               # HealthAssistantChat.jsx
    │   ├── chw/                # CHWPortal.jsx + 6 clinical/sync modals
    │   ├── doctor/             # DoctorPortal.jsx
    │   ├── layout/             # AppShell.jsx
    │   ├── maps/               # NearbyHospitalsMap.jsx
    │   ├── patient/            # PatientPortal.jsx
    │   ├── public/             # LandingPage.jsx
    │   ├── shared/             # LanguageContext, LanguageSwitcher, PatientDetailModal, ToastContainer, NotificationsDrawer, VoiceInputButton, ErrorBoundary, ui/Primitives
    │   └── supervisor/         # SupervisorDashboard.jsx, AnalyticsCharts.jsx
    ├── data/                   # initialData.js (demo seed), counsellingScripts.js (4-lang ThinkLets)
    ├── lib/
    │   ├── auth.js             # Real Supabase auth + tree-shaken Demo Mode + session restore
    │   ├── authRateLimiter.js  # Client-side 5-attempt / 60s lockout
    │   ├── supabaseClient.js   # Env sanitization + Supabase client initialization
    │   ├── chat/               # redFlagDetector.js, chatLogger.js
    │   ├── crypto/             # encryption.js (Web Crypto PBKDF2 + AES-GCM)
    │   ├── db/                 # dexieDb.js + 10 Supabase/local repository modules
    │   ├── notifications/      # notificationStore.js, browserNotifications.js
    │   ├── speech/             # speechRecognition.js (STT + BP parser), speechSynthesis.js (TTS)
    │   └── sync/               # syncEngine.js (outbox push, backoff, conflict detection)
    └── utils/
        ├── predictionEngine.js # 3 deterministic CDSS risk formulas + 5 benchmark cases
        ├── supabaseErrorMapper.js # Localized Supabase Auth error mapper
        ├── pdfExport.js        # Printable PDF Health Passport & CSV export
        ├── localeFormat.js     # Intl date/time/number formatting for EN/HI/KN/MR
        └── translations/       # en.js, hi.js, kn.js, mr.js (1,119 keys each)
```

### How the App Boots & Routes (`index.html` -> `src/main.jsx` -> `src/App.jsx`)
1. **`index.html`** defines `<div id="root" class="theme-light">` and loads `<script type="module" src="/src/main.jsx">`.
2. **`src/main.jsx`** imports bundled `@fontsource/noto-sans-kannada` (`400`, `600`, `700`) and `@fontsource/noto-sans-devanagari` (`400`, `600`, `700`), imports `./index.css`, calls `initPWA()` (`src/registerServiceWorker.js`) to register the Workbox service worker, and mounts `<App />` inside `<StrictMode>`.
3. **`src/App.jsx`** wraps `AppContent` in `<ErrorBoundary>`, `<LanguageProvider>`, and `<ToastProvider>`.
4. **Lazy Loading:** All 5 role portals (`CHWPortal`, `PatientPortal`, `DoctorPortal`, `SupervisorDashboard`, `AdminPortal`) plus `HealthAssistantChat` and `SignInPage` are loaded via `React.lazy(() => import(...))` and rendered inside `<Suspense fallback={<PortalFallback />}>` so the initial landing page bundle stays small.
5. **View & Role Routing:** `AppContent` maintains `currentView` (`'landing' | 'auth' | 'app'`) and `userRole` (`'chw' | 'doctor' | 'patient' | 'supervisor' | 'admin'`). On mount, `restoreAuthenticatedUser()` (`src/lib/auth.js:388`) checks Supabase `getSession()` + server-side `profiles` (`status === 'approved'`), or restores a `local_demo` session from `sessionStorage` if `isDemoModeActive()` is true. Authenticated users enter `<AppShell>` and are routed by `userRole` inside `<RoleGuard requiredRole={...}>` (`src/App.jsx:700-767`), with Doctors defaulting to `'triage'` and other roles to `'overview'`.

### Reading Order ("Main Code" to Read First)
1. `src/main.jsx` & `src/App.jsx` (boot, routing, state handlers)
2. `src/lib/supabaseClient.js`, `src/lib/auth.js`, `src/components/auth/SignInPage.jsx` (auth & demo isolation)
3. `src/utils/predictionEngine.js` (CDSS risk algorithms)
4. `src/lib/db/dexieDb.js`, `src/lib/db/patients.js`, `src/lib/sync/syncEngine.js`, `src/lib/crypto/encryption.js` (offline-first storage, sync, encryption)
5. `api/chat.js`, `src/lib/chat/redFlagDetector.js`, `src/components/chat/HealthAssistantChat.jsx` (AI pipeline & safety)
6. `supabase/migrations/20261028000000_init_chw_schema.sql` through `20261129000000_validate_signup_role.sql` (cloud schema & RLS)

---

## 3. Technology Stack, Where Each Is Used and Why

### Libraries & Tooling (`package.json`)

| Package | Version | What It Is | Where Used | Problem Solved & Why Chosen |
| :--- | :--- | :--- | :--- | :--- |
| `react` / `react-dom` | `^19.2.6` | UI component library | Entire `src/` | Component-based SPA state management & `React.lazy` code splitting; standard ecosystem fit. |
| `vite` / `@vitejs/plugin-react` | `^8.0.12` / `^6.0.1` | Build tool & dev server | `vite.config.js`, `npm run build` | Fast ESM HMR and Rollup production bundling with dead-code elimination (`IS_DEMO_BUILD`). |
| `dexie` | `^4.4.7` | IndexedDB wrapper | `src/lib/db/dexieDb.js` | Structured client-side tables, compound indexes, and transactions; simpler and safer than raw `indexedDB` APIs. |
| `@supabase/supabase-js` | `^2.118.0` | Supabase JS SDK | `src/lib/supabaseClient.js`, `api/chat.js`, `api/register.js` | Unified Auth, PostgREST queries, and JWT verification with PostgreSQL RLS. |
| `lucide-react` | `^1.27.0` | SVG icon library | All JSX components | Tree-shakeable, crisp UI/clinical icons without heavy icon font bundles. |
| `@fontsource/noto-sans-kannada` | `^5.3.0` | Self-hosted Kannada font | `src/main.jsx` | Guarantees offline rendering of Kannada (`kn`) scripts inside the PWA without relying on Google Fonts network access. |
| `@fontsource/noto-sans-devanagari` | `^5.3.0` | Self-hosted Devanagari font | `src/main.jsx` | Guarantees offline rendering of Hindi (`hi`) and Marathi (`mr`) scripts in the PWA. |
| `vite-plugin-pwa` | `^2.0.0` | Vite Workbox PWA plugin | `vite.config.js`, `src/registerServiceWorker.js` | Auto-generates `sw.js` and `manifest.webmanifest`, precaching static assets (69 entries in build) for offline field use. |
| `vitest` | `^4.1.11` | Unit test runner | `*.test.js`, `npm test` | Native Vite ESM compatibility for fast unit tests without separate Babel/Jest config. |
| `@playwright/test` | `^1.65.1` | Headless browser E2E runner | `ui-tests/responsive-matrix.spec.js`, `npm run test:ui` | Verifies real rendered layout, 48px tap targets, horizontal overflow, and i18n across 288 viewport/theme/language combos. |
| `eslint` + plugins | `^10.3.0` | Static code linter | `eslint.config.js`, `npm run lint` | Catches unused vars, duplicate object keys, and React hook dependency bugs. |

*Note on PDF & Charts:* There is **no `jspdf` or `chart.js` library** in `package.json`. PDF reports use browser-native `window.open` + `window.print()` (`src/utils/pdfExport.js`), and analytics charts in `src/components/supervisor/AnalyticsCharts.jsx` are built with custom HTML/CSS progress bars and grid cards—eliminating external charting bundle weight.

### Cloud Services
- **Supabase (Auth + PostgreSQL + RLS):** Chosen over Firebase because relational foreign keys (`patients` -> `visits` -> `predictions`, `referrals`) and PostgreSQL Row Level Security (`auth.uid()`, `SECURITY DEFINER` signup triggers) model multi-role healthcare access cleanly with standard SQL. *(Note: Supabase Realtime subscriptions are **not** used in `src/`; updates are fetched on load/sync.)*
- **Vercel (Static Hosting + Serverless Functions):** Hosts the Vite SPA and runs `api/chat.js`, `api/health.js`, and `api/register.js` so `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly server-side.
- **Google Gemini API (`generativelanguage.googleapis.com`):** Powers the online Health Assistant via `api/chat.js` (`gemini-3.5-flash-lite` default, configurable via `GEMINI_MODEL`, with `gemini-3.7-flash` automatic fallback).

### Environment Variables

| Variable | Side | Read By | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Client + Server | `src/lib/supabaseClient.js`, `api/chat.js`, `api/health.js`, `api/register.js`, `scripts/check-env.mjs` | Supabase project REST/Auth URL |
| `VITE_SUPABASE_ANON_KEY` | Client + Server | `src/lib/supabaseClient.js`, `api/chat.js`, `api/health.js`, `api/register.js` | Public Supabase anon key (legacy `eyJ...`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client + Server | Same as above (either key is accepted) | Public Supabase publishable key (`sb_publishable_...`) |
| `VITE_DEMO_MODE` / `VITE_ENABLE_DEMO_ACCESS` | Client (build-time) | `src/lib/auth.js` (`isDemoModeActive`, `IS_DEMO_BUILD`), `src/lib/db/profiles.js` | Enables/tree-shakes Demo Mode personas (`false` strips them) |
| `GEMINI_API_KEY` (or `AI_API_KEY`) | **Server only** | `api/chat.js`, `api/health.js` | Google Gemini API secret key |
| `GEMINI_MODEL` | **Server only** | `api/chat.js`, `api/health.js` | Overrides default `gemini-3.5-flash-lite` |
| `GEMINI_UPSTREAM_TIMEOUT_MS` | **Server only** | `api/chat.js` | Timeout per Gemini request (clamped 100–25,000 ms; default `22000`) |
| `ALLOW_DEMO_CHAT` | **Server only** | `api/chat.js`, `api/health.js` | Enables `x-chw-demo-session: true` chat requests when `'true'`/`'1'` |
| `DEMO_CHAT_DAILY_LIMIT` | **Server only** | `api/chat.js` | Per-instance daily cap on demo chat requests (default `200`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server / CLI only** | `api/register.js`, `scripts/seed-users.js` | Bypasses RLS for admin user creation / email auto-confirm |

---

## 4. Authentication and Roles

```mermaid
sequenceDiagram
    actor U as User (SignInPage.jsx)
    participant A as auth.js + authRateLimiter.js
    participant S as Supabase Auth (GoTrue)
    participant DB as Postgres (auth.users -> public.profiles)

    alt Demo Login (VITE_DEMO_MODE=true)
        U->>A: signInWithCredentials({ useDemoCredentials: true })
        A->>A: Check RAW_DEMO_CREDENTIALS & password
        A->>U: Save sessionStorage('chw_auth_session', source='local_demo') + setUserEncryptionContext(id)
    else Real Sign-Up
        U->>A: signUpWithCredentials({ email, password, fullName, role })
        A->>S: supabase.auth.signUp(...)
        S->>DB: INSERT auth.users -> triggers handle_new_user()
        DB->>DB: Patient => status='approved'; CHW/Doctor/Supervisor => status='pending'; Admin => REJECTED/blocked
    else Real Sign-In
        U->>A: signInWithCredentials({ email, password })
        A->>A: getLockoutStatus(email) (max 5 fails -> 60s lock)
        A->>S: signInWithPassword({ email, password })
        S-->>A: JWT + user
        A->>DB: SELECT * FROM public.profiles WHERE id = user.id
        alt profile.status === 'approved'
            A->>U: Persist sessionStorage + setUserEncryptionContext(user.id)
        else status is pending / rejected / suspended
            A->>S: signOut()
            A-->>U: Throw coded error -> mapSupabaseAuthError() (EN/HI/KN/MR)
        end
    end
```

### Exact Implementation Details
- **Email & Password Normalization (`src/lib/auth.js:137, 311`):** Both `signInWithCredentials` and `signUpWithCredentials` normalize email identically via `(email || '').trim().toLowerCase()`. Passwords are **not** altered or trimmed during sign-in/sign-up, and sign-up enforces `password.length >= 8`.
- **Sign-Up Flow (`signUpWithCredentials`, `src/lib/auth.js:302-383`):**
  1. **Patient Sign-Up:** Client allows `role` in `['chw', 'doctor', 'supervisor', 'patient']` and calls `supabase.auth.signUp` with `user_metadata` (`full_name`, `role`, `language_pref`, `phone`, `village`). On `auth.users` insert, the `SECURITY DEFINER` trigger `public.handle_new_user()` (`20261129000000_validate_signup_role.sql`) inserts into `public.profiles` with `role = 'patient'` and `status = 'approved'`, allowing immediate sign-in.
  2. **CHW / Doctor / Supervisor Sign-Up:** Same `supabase.auth.signUp` call, but `handle_new_user()` sets `status = 'pending'`. When the CHW tries to sign in before approval, `signInWithCredentials` reads `public.profiles`, sees `status === 'pending'`, immediately calls `supabase.auth.signOut()`, and throws `code: 'account_pending'` (`src/lib/auth.js:246-249`).
  3. **Duplicate / Enumeration Protection:** If `data.user.identities` is an empty array (`[]`), `auth.js:351` throws `code: 'user_already_exists'`.
- **Sign-In & Self-Healing (`signInWithCredentials`, `src/lib/auth.js:136-295`):**
  - If `useDemoCredentials && matchedDemo` is true AND `isDemoModeActive()` is true, it authenticates locally (`source: 'local_demo'`) without calling Supabase.
  - Otherwise it calls `supabase.auth.signInWithPassword`. Role and status are **never** trusted from client metadata alone; `auth.js:204-205` queries `public.profiles`. If no profile row exists yet (`!profile && !profileError`), `auth.js:207-235` attempts a safe self-heal `INSERT` into `public.profiles` (permitted by RLS policy `"Users can insert their own profile"` in `20261113000000_auth_self_heal_and_resilience.sql:96`, which strictly enforces `status = 'approved'` only for `'patient'` and `'pending'` for staff).
- **Rate Limiter (`src/lib/authRateLimiter.js`):** Tracks failed attempts per normalized email in `sessionStorage` (`chw_auth_attempts_<email>`, with a `Map` fallback in Node). After `MAX_FAILED_ATTEMPTS = 5`, locks out the email for `LOCKOUT_DURATION_MS = 60_000` (60 seconds). Successful sign-in calls `resetFailedAttempts(normalizedEmail)`.
- **Error Mapping (`src/utils/supabaseErrorMapper.js`):** `mapSupabaseAuthError(rawError, lang)` maps Supabase codes (`invalid_credentials`, `email_not_confirmed`, `over_email_send_rate_limit`, `too_many_requests`, `user_not_found`, `profile_missing`, `profile_read_failed`, `account_pending`, `account_rejected`, `account_suspended`, `network_error`) into localized EN/KN/HI/MR strings. For `email_not_confirmed`, `SignInPage.jsx` displays a **"Resend verification email"** button calling `resendVerificationEmail(email)` (`auth.js:480-487`).
- **Session Persistence & Password Reset:**
  - `restoreAuthenticatedUser()` (`auth.js:388-436`) re-verifies Supabase sessions against `public.profiles` on page reload (signing out if status was revoked to `suspended`/`rejected`), or restores `local_demo` from `sessionStorage('chw_auth_session')` only if `isDemoModeActive()` is true.
  - `signOutAuthenticatedUser()` (`auth.js:441-457`) clears the volatile encryption key (`clearUserEncryptionContext()`), signs out of Supabase, and removes `sessionStorage('chw_auth_session')`.
  - `requestPasswordReset(email)` calls `supabase.auth.resetPasswordForEmail(..., { redirectTo: '${origin}/#reset' })`. `App.jsx:107-118` detects `#reset` / `type=recovery` in the URL hash, switches `SignInPage` to `'reset'` mode, and `resetPasswordWithToken(newPassword)` calls `supabase.auth.updateUser({ password })`.
- **RoleGuard (`src/components/auth/RoleGuard.jsx`):** Uses `verifyRoleAccess(currentUser, requiredRole)` (`auth.js:522-526`), which requires `user && user.status === 'approved' && user.role === requiredRole`. If mismatched, it displays an access-restricted screen with a button to switch back to the user's authorized portal.

---

## 5. The Portals

All portals are wrapped in `<AppShell>` (`src/components/layout/AppShell.jsx`) and `<RoleGuard>` (`src/components/auth/RoleGuard.jsx`). Data mutations flow up to callbacks in `src/App.jsx`, which call `src/lib/db/*` and update React state.

| Surface / Portal | File Path | Main Sub-Components / Tabs | Data Read / Written & DB Functions Called |
| :--- | :--- | :--- | :--- |
| **Landing Page** | `src/components/public/LandingPage.jsx` | Hero section, 5-role overview cards, sample patient preview card, language switcher, Sign In / Demo CTAs | No DB writes; navigates to `SignInPage` (`auth` view) |
| **CHW Portal** | `src/components/chw/CHWPortal.jsx` | Tabs (`home`, `patients`, `chatbot`, `referrals`, `hospitals`, `sync`); launches `GuidedScreeningWizard`, `PatientRegistrationModal`, `PatientDetailModal`, `ClinicalDecisionSupportModal`, `MedicationTrackerModal`, `ThinkLetsCounsellingModal`, `OfflineSyncQueueModal`, `NearbyHospitalsMap`, `HealthAssistantChat` | Reads `patients`, `offlineQueue`, `syncLogs`. Writes via `App.jsx`: `savePatient()`, `deletePatient()`, `savePrescriptions()`, `saveReferral()`, `saveCounsellingSession()`, `executeSync()`, `logAuditEvent()`. |
| **Doctor Portal** | `src/components/doctor/DoctorPortal.jsx` | Tabs (`triage`, `patients`, `medicines`); opens `PatientDetailModal` & `MedicationTrackerModal`; Referral Approve/Decline modal with doctor notes | Reads `patients` (filtered for active referrals). Writes: `updateReferralStatus()` (`referrals.js`), `savePrescriptions()` (`prescriptions.js`), `saveReferral()`, `logAuditEvent()`. |
| **Patient Portal** | `src/components/patient/PatientPortal.jsx` | Tabs (`overview`, `medicines`, `chatbot`, `ocr`); personal health passport, daily medication taken toggle, SOS alert toast, simulated OCR scanner, AI chat | Reads `activePatient` from `patients`. Writes: `savePatient()` when toggling `takenToday` on medicines; `logChatInteraction()` in chat tab. |
| **Supervisor Dashboard** | `src/components/supervisor/SupervisorDashboard.jsx` | Tabs (`overview`, `analytics`, `team`, `staff`); includes `AnalyticsCharts` (`src/components/supervisor/AnalyticsCharts.jsx`), risk filter, CSV/PDF export, staff approval | Reads `patients`, `chwList`, `syncLogs`; fetches `fetchAllProfiles()` (`profiles.js`). Writes: `updateProfileRoleAndStatus()` (`profiles.js`). |
| **Admin Portal** | `src/components/admin/AdminPortal.jsx` | Tabs (`analytics`, `test_lab`, `users`, `hospitals`, `ml_config`, `fhir`, `audit`); includes `PredictionTestLab`, `/api/health?deep=1` AI tester, FHIR R4 JSON exporter | Reads `patients`, `auditLogs`; fetches `fetchAllProfiles()`. Writes: `updateProfileRoleAndStatus()`. *Note:* `hospitals` and `mlThresholds` are local component state (`useState`), not persisted to Postgres. |
| **Maps / Hospitals Directory** | `src/components/maps/NearbyHospitalsMap.jsx` | Searchable directory of community health centers & district hospitals with bed counts, specialties, phone, and emergency routes | Reads `INITIAL_HOSPITALS` from `src/data/initialData.js` (static sample data; no live GPS/Google Maps tile embed). |

---

## 6. Clinical Decision Support / Prediction Engine

### What Kind of "AI/ML" Is This? (Honest Viva Statement)
The Clinical Decision Support System (CDSS) in `src/utils/predictionEngine.js` (`assessPatientRisk`) is **100% deterministic, rule-based, and hand-weighted**. **No model is trained on a clinical dataset.** All thresholds are taken from **AHA 2017 Hypertension Guidelines**, **ADA 2024 Standards of Care**, and **WHO PEN Guidelines** (`ALGORITHM_METADATA` in `predictionEngine.js:21-27`). In a viva, describe it accurately as *"a deterministic, guideline-informed clinical risk stratification engine offering three configurable scoring formulas (Guideline Ensemble, Logistic Risk Formula, and Hierarchical Clinical Decision Tree) with transparent per-feature attribution."*

### Inputs & Three Scoring Models (`assessPatientRisk(patient, selectedModel)`)
- **Inputs (`predictionEngine.js:36-46`):** `age`, `bmi`, `systolic`, `diastolic`, `glucose`, `glucoseType` (`'fasting' | 'random' | 'postprandial'`), `symptoms` (array), `familyHistory`, `smoking`, `alcohol`, `activeLifestyle`.
- **Thresholds & Hand-Assigned Feature Weights:**
  - **Hypertension (`htScore`):** Crisis (`systolic >= 180 || diastolic >= 120`) = `+55`; Stage 2 (`>=140 / >=90`) = `+38`; Stage 1 (`130–139 / 80–89`) = `+22`; Elevated (`120–129 & <80`) = `+12`; Normal = `+2`. Co-factors: Age `>=60` (`+18`) or `45–59` (`+10`); BMI `>=30` (`+15`) or `25–29.9` (`+8`); `familyHistory` (`+12`); `smoking` (`+14`); `alcohol` (`+6`); `!activeLifestyle` (`+8`); `chest_pain` (`+28`) or `headache`/`dizziness` (`+12`).
  - **Diabetes (`dbScore`):** `glucose >= 300` = `+55`; Diabetic (`fasting >= 126` or non-fasting `>= 200`) = `+38`; Prediabetic (`fasting 100–125` or `postprandial 140–199`) = `+20`; Normal = `+2`. Co-factors: BMI `>=30` (`+18`) or `25–29.9` (`+10`); `familyHistory` (`+15`); Age `>=45` (`+12`); Symptoms (`polyuria +12`, `polydipsia +12`, `blurred_vision +10`, `fatigue +6`); `!activeLifestyle` (`+8`).

1. **Model 1 — Guideline Ensemble Score (`RISK_SCORING_MODELS.GUIDELINE_ENSEMBLE`, default):**
   - Hypertension: $\text{rawScore} = \text{htScore} + \max(0, (\text{systolic} - 120) \times 0.65)$, clamped to `[5, 99]`. Confidence = `96%`.
   - Diabetes: $\text{baseline} = 100$ (fasting), $140$ (postprandial), or $200$ (random); $\text{rawScore} = \text{dbScore} + \max(0, (\text{glucose} - \text{baseline}) \times 0.38)$, clamped to `[5, 99]`. Confidence = `97%`.
2. **Model 2 — Logistic Risk Formula (`RISK_SCORING_MODELS.LOGISTIC_FORMULA`):**
   - Hypertension: $\text{logit} = -3.5 + 0.035(\text{systolic}) + 0.04(\text{diastolic}) + 0.03(\text{age}) + 0.04(\text{bmi}) + (0.8 \text{ if smoking})$; $P = \text{round}(\frac{100}{1 + e^{-\text{logit}}})$. Confidence = `90%`.
   - Diabetes: $\text{logit} = -3.8 + 0.022(\text{glucose}) + 0.05(\text{bmi}) + 0.025(\text{age}) + (0.9 \text{ if familyHistory})$; $P = \text{round}(\frac{100}{1 + e^{-\text{logit}}})$. Confidence = `91%`.
3. **Model 3 — Hierarchical Clinical Decision Tree (`RISK_SCORING_MODELS.CLINICAL_DECISION_TREE`):**
   - Hypertension branches: `systolic >= 180 || chest_pain` -> `95%`; `systolic >= 140 && age >= 45` -> `78%`; `systolic >= 130 || bmi >= 28` -> `48%`; else `12%`. Confidence = `88%`.
   - Diabetes branches: `glucose >= 200 || (fasting && glucose >= 126)` -> `92%`; `glucose >= 140 && bmi >= 27` -> `74%`; `glucose >= 110 || familyHistory` -> `42%`; else `10%`. Confidence = `89%`.

- **Categorical Risk Tier (`htRiskLevel`, `dbRiskLevel`, `overallRiskLevel`) & Outputs:**
  - `overallRiskLevel` is the worst of `htRiskLevel` and `dbRiskLevel`: `Critical` (BP `>=180/120` or `chest_pain && systolic >= 140` or `glucose >= 300` or `glucose >= 200` with `polyuria`/`polydipsia`), `High` (BP `>=140/90` or Diabetic glucose cutoff), `Moderate` (BP `130–139/80–89` or Prediabetes or `probability >= 35`), else `Low`.
  - Outputs: `riskPercentage` (`max(htProbability, dbProbability)`), `confidenceScore` (average of HT/DB confidence), `requiresReferral` (`true` for `High`/`Critical`), `referralUrgency` (`'Immediate / Urgent (24-48h)'`, `'Routine Clinical (7 Days)'`, or `'None'`), `followUpDays` (`2`, `7`, `14`, or `30`), `whyThisResult`, and `suggestedActions`.
- **Model Selection & Admin Config Note:** `GuidedScreeningWizard` and `PatientRegistrationModal` default to `GUIDELINE_ENSEMBLE`; `ClinicalDecisionSupportModal` and `PredictionTestLab` let the user switch between all 3 models interactively. **Important:** The threshold sliders in `AdminPortal.jsx:38-43, 511-548` (`mlThresholds`) only update local UI state in `AdminPortal` and are **not** wired into `predictionEngine.js`.

### Worked Examples (Verified by Running `assessPatientRisk` Directly)

| Sample Patient | Inputs | Guideline Ensemble Output | Logistic Formula Output | Decision Tree Output |
| :--- | :--- | :--- | :--- | :--- |
| **1. Aarav Mehta** (`CASE-001`) | Age 28, BP `118/76`, Random Glucose `92`, BMI `22.1`, active, no history/symptoms | `Low` (`5%`), HT `5%`, DB `5%`, Referral: `false`, Follow-up: `30d` | `Moderate` (`100%`), HT `100%`, DB `51%`, Referral: `false`, Follow-up: `14d` | `Low` (`12%`), HT `12%`, DB `10%`, Referral: `false`, Follow-up: `30d` |
| **2. Priya Sharma** (`CASE-002`) | Age 54, BP `136/86`, Fasting Glucose `106`, BMI `27.2`, `headache`, `familyHistory`, inactive | `Moderate` (`82%`), HT `82%`, DB `67%`, Referral: `false`, Follow-up: `14d` | `Moderate` (`100%`), HT `100%`, DB `89%`, Referral: `false`, Follow-up: `14d` | `Moderate` (`48%`), HT `48%`, DB `42%`, Referral: `false`, Follow-up: `14d` |
| **3. Fatima Begum** (`CASE-004`) | Age 68, BP `188/114`, Random Glucose `160`, BMI `31.0`, `chest_pain`, `dizziness`, `familyHistory`, `smoking`, inactive | `Critical` (`99%`), HT `99%`, DB `55%`, Referral: `true` (`24-48h`), Follow-up: `2d` | `Critical` (`100%`), HT `100%`, DB `98%`, Referral: `true` (`24-48h`), Follow-up: `2d` | `Critical` (`95%`), HT `95%`, DB `74%`, Referral: `true` (`24-48h`), Follow-up: `2d` |

*Honest observation from running the code:* Because the hand-written `LOGISTIC_FORMULA` uses an unscaled intercept (`-3.5`) with raw `systolic`/`diastolic` values, even healthy `Aarav Mehta` yields `logit = +5.394` (`100%` HT probability -> `Moderate` tier). The default `GUIDELINE_ENSEMBLE` and `CLINICAL_DECISION_TREE` both classify `CASE-001` as `Low` (`5%` / `12%`).

### Where Results Feed & Test Coverage
- **Downstream Consumers:** `GuidedScreeningWizard.jsx`, `PatientRegistrationModal.jsx`, `ClinicalDecisionSupportModal.jsx`, `CHWPortal.jsx` (auto-referral & high/critical alert notifications in `App.jsx`), and `PredictionTestLab.jsx`.
- **Tests:** `src/utils/predictionEngine.test.js` (7 tests) verifies all 5 `CLINICAL_BENCHMARK_TEST_CASES` (`CASE-001` through `CASE-005`), feature explanations, and clinical action recommendations.

---

## 7. Guided Screening Wizard and Vitals Entry

`src/components/chw/GuidedScreeningWizard.jsx` implements a 7-step screening workflow:
1. **Step 1 (Patient):** Select an existing patient or enter new demographics (`name`, `age`, `gender`, `phone`, `address`).
2. **Step 2 (Vitals & Biometrics):** Enter `systolic`/`diastolic` BP, `glucose` + `glucoseType` (`random`, `fasting`, `post_meal`), `weight` (kg), and `height` (cm). `calculateBMI(w, h)` (`(w / (h/100)^2).toFixed(1)`) updates BMI live. Inline category previews highlight `Hypertensive Range` (`>=140`), `Elevated` (`>=120`), `Diabetic Range` (`>=200`), or `Prediabetic` (`>=140`).
   - **Speech Input of Vitals:** `VoiceInputButton` calls `startVoiceRecognition()` (`src/lib/speech/speechRecognition.js`) and `parseSpokenBloodPressure(text)` (extracts systolic/diastolic pairs such as `"130 by 85"` or `"140 over 90"`).
3. **Step 3 (Symptoms):** Toggle 7 structured symptoms (`chest_pain` [Critical], `headache`, `dizziness`, `polyuria`, `polydipsia`, `blurred_vision`, `fatigue`), with optional voice matching.
4. **Step 4 (Medical History):** Toggle `familyHistory` of diabetes/hypertension.
5. **Step 5 (Lifestyle):** Toggle `smoking` (tobacco/beedi/cigarette) and `activeLifestyle` (30+ min daily activity).
6. **Step 6 (Assessment):** Runs `assessPatientRisk(formData, selectedModel)` and displays the overall traffic-light risk card, HT/DB sub-scores, confidence, follow-up days, and top 4 feature explanations.
7. **Step 7 (Clinical Actions):** Lets the CHW **Generate Urgent Hospital Referral** (when `isHighRisk`), **Conduct ThinkLets Counselling Session**, or **Save Record & Return to Dashboard**. Saving calls `onSavePatient(finalRecord)` -> `savePatient()` (`src/lib/db/patients.js`), which also records a longitudinal visit via `recordPatientVisit()` (`src/lib/db/visits.js`).

---

## 8. ThinkLets Counselling

- **Content & Code:** Localized scripts live in `src/data/counsellingScripts.js` (`LOCALIZED_SCRIPTS` + `getLocalizedThinkLetsScripts(lang)` across `en`, `kn`, `hi`, `mr`). The player UI is `src/components/chw/ThinkLetsCounsellingModal.jsx`, and cloud persistence is in `src/lib/db/counselling.js` (`saveCounsellingSession`).
- **Structure of a ThinkLet (`counsellingScripts.js:9-42`):**
  ```js
  {
    id: 'diabetes_management',
    category: 'Diabetes',
    title: 'Type 2 Diabetes Education & Glucose Control',
    icon: '🩸',
    targetRisk: ['Moderate', 'High', 'Critical'],
    steps: [
      {
        id: 'step_1',
        title: 'Explain Blood Sugar Basics',
        script: '“Hello [Patient Name]. Your blood sugar reading today is [Glucose] mg/dL...”',
        actionItem: 'Confirm patient understands what their glucose reading means.'
      }
      // ... steps 2..4
    ]
  }
  ```
- **CHW Workflow, Language Switching & TTS:**
  1. Modal initializes `activeLang` from `LanguageContext` (`currentAppLang`), and includes a header language `<select>` so the CHW can switch script & voice language mid-session independently of the app UI.
  2. Placeholders (`[Patient Name]`, `[Glucose]`, `[BP_Systolic]`, `[BP_Diastolic]`) are interpolated with the patient's real vitals (`ThinkLetsCounsellingModal.jsx:92-96`).
  3. **Audio (TTS):** Clicking **Read Aloud** calls `speakText(text, { lang: activeLang, rate: speechRate, onVoiceUnavailable })` (`src/lib/speech/speechSynthesis.js`), supporting `0.8x`, `0.95x`, and `1.2x` playback speeds and warning via toast if the device lacks a native regional TTS voice.
  4. **Completion & Save:** CHW checks off completed steps (`completedStepIds`), enters patient feedback/commitment notes (`sessionNotes`), and submits `handleSaveSession` -> `onSaveCounsellingSession(patient.id, sessionRecord)` -> `saveCounsellingSession()` (`src/lib/db/counselling.js`), inserting into Supabase `counselling_sessions` (`patient_id`, `thinklet_id`, `language`, `completed_steps`, `patient_commitment`). *(Note: `ThinkLetsCounsellingModal` sends `notes` and `completedStepsCount`, while `counselling.js:22-23` reads `sessionRecord.completedSteps` and `sessionRecord.commitment`, so those two optional fields default to `[]` and `null` unless mapped.)*

---

## 9. The Chatbot

```mermaid
sequenceDiagram
    actor U as CHW / Patient (HealthAssistantChat.jsx)
    participant RF as redFlagDetector.js (Client + Server)
    participant API as api/chat.js (Vercel Serverless)
    participant SUPA as Supabase Auth
    participant GEM as Google Gemini API

    U->>RF: User submits message (EN/HI/KN/MR)
    U->>API: POST /api/chat { message, language, history, stream: true }
    API->>API: Rate limit (30/min IP; demo 10/min IP & 200/day)
    alt Real User
        API->>SUPA: supabase.auth.getUser(Bearer token)
    else Demo User
        API->>API: Check x-chw-demo-session='true' & ALLOW_DEMO_CHAT='true' (reject patient context)
    end
    API->>API: cleanInput() (trim, strip boilerplate/injection, cap 600 chars)
    API->>RF: detectClinicalRedFlag(message, lang)
    alt Red Flag Detected (Pre-eclampsia / Cardiac / Stroke / etc.)
        RF-->>API: { isRedFlag: true, alert }
        API-->>U: 200 OK { source: 'red_flag_engine', badge: 'urgent_referral', code: 'red_flag' }
    else Safe Query
        API->>GEM: POST v1beta/models/{primary}:streamGenerateContent?alt=sse
        alt Primary fails with 404/429/503 or timeout
            API->>GEM: Retry once with gemini-3.7-flash
        end
        GEM-->>API: SSE deltas / JSON reply
        API-->>U: Streamed delta chunks + { done: true, model }
    end
```

### Complete Pipeline Details (`api/chat.js`, `api/health.js`, `src/lib/chat/redFlagDetector.js`, `src/components/chat/HealthAssistantChat.jsx`)
1. **UI Component (`HealthAssistantChat.jsx`):** Renders chat bubbles, starter prompt chips, a user consent checkbox for logging, voice input (`VoiceInputButton`), TTS read-aloud (`speakText`), copy button, and emergency 108 referral cards.
2. **Client Safety & Request Dispatch:** Sends `POST /api/chat` with `Authorization: Bearer <token>` (real user) or `x-chw-demo-session: true` (demo user), `language`, `history` (last 6 turns, max 600 chars each), and `stream: true`. Consented chats are logged to Supabase `chat_logs` via `logChatInteraction()` (`src/lib/chat/chatLogger.js`).
3. **Server Auth & Rate Limiting (`api/chat.js:111-174`):**
   - Global IP limit: `30` requests/minute (`isRateLimited`).
   - Real users: Bearer JWT verified with `supabase.auth.getUser(token)`.
   - Demo users: Allowed **only** if server env `ALLOW_DEMO_CHAT=true` (`10` req/min per IP, `DEMO_CHAT_DAILY_LIMIT` default `200`/day per instance). Demo requests containing `context` keys are rejected (`400 demo_patient_data_rejected`).
4. **Input Cleaning (`cleanInput`, `api/chat.js:75-90`):** Trims whitespace, collapses spaces, strips web boilerplate (`cookie policy`, `privacy policy`, etc.) and common prompt-injection phrases (`ignore previous instructions`, `jailbreak`, `developer mode`), and truncates at `600` characters (`wasTruncated` flag).
5. **Deterministic Red-Flag Detector (`src/lib/chat/redFlagDetector.js`):** Runs **before** Gemini in all 4 languages (`en`, `kn`, `hi`, `mr`). Checks 7 categories in priority order—**`PREGNANCY_DANGER`** (pre-eclampsia/eclampsia signs) first, followed by `CARDIAC`, `RESPIRATORY`, `STROKE`, `CONSCIOUSNESS`, `HEMORRHAGE`, and `CRITICAL_VITALS`. Matches immediately return a 108 ambulance warning without calling Gemini.
6. **Gemini Configuration, Fallback & Failures (`api/chat.js:211-404`):**
   - **System Prompt (`buildSystemPrompt()`):** Instructs Gemini to act as a rural Karnataka/Maharashtra ASHA/ANM assistant, answer in the user's selected language (`[Language: ${lang}]`), treat user content as untrusted, avoid diagnosing or giving specific medicine doses, and remind users to consult a doctor/PHC or call 108 in emergencies.
   - **Model & Generation Settings:** `GEMINI_MODEL` (default `'gemini-3.5-flash-lite'`), `maxOutputTokens: 600`, `thinkingConfig: { thinkingLevel: 'minimal' }`, `GEMINI_UPSTREAM_TIMEOUT_MS` default `22000` ms (clamped `100–25000`).
   - **Fallback:** On primary failure with HTTP `404`, `429`, `503`, or timeout (`AbortError`), retries once with `'gemini-3.7-flash'`.
   - **Error Handling & Removed Offline Chatbot:** Previously an offline keyword/KB fallback invented answers when Gemini was down. That offline chatbot was **removed** (`api/chat.js:10, 210`). Missing keys (`503 no_key`), quotas (`429 quota_exceeded`), bad models (`404 bad_model`), timeouts (`504`/`502 timeout`), and network errors return explicit structured errors so the UI never fabricates medical advice.
7. **Health Endpoint (`api/health.js`):** `GET /api/health` reports AI/DB config status without leaking secrets. `GET /api/health?deep=1` (rate-limited to `3` requests/min/IP, `8s` timeout) sends a minimal `"Reply with OK."` probe to Gemini and returns `{ ok, model, latencyMs, upstreamStatus, upstreamMessage }`. Used by the Admin Portal's **"Test AI Connection"** button.

---

## 10. Translation / Multilingual System

- **Dictionaries (`src/utils/translations/`):** `en.js`, `hi.js`, `kn.js`, and `mr.js` (combined via `index.js` and `src/utils/translations.js`) each contain **1,119 keys** with 100% parity verified by `scripts/check-i18n.js --strict` and `src/utils/translations.test.js`.
- **Provider & Persistence (`src/components/shared/LanguageContext.jsx`):**
  - Stores selected code (`'en' | 'hi' | 'kn' | 'mr'`) in `localStorage` under `'chw_app_language'`.
  - Updates `document.documentElement.lang` and `document.title` (`appPageTitle`) whenever `language` changes.
  - Exposes `t(key)` (with fallback to `TRANSLATIONS.en[key]`, then `key`) via `useLanguage()`.
- **Regional Fonts (`src/main.jsx` & `src/index.css`):** Bundles `@fontsource/noto-sans-kannada` and `@fontsource/noto-sans-devanagari` (`400`, `600`, `700`) directly into `dist/assets/*.woff2` for offline rendering, with `line-height >= 1.6` for Kannada and Devanagari legibility.
- **Locale-Aware Formatting (`src/utils/localeFormat.js`):** Maps app codes to `Intl` locales (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`) for `formatLocalizedNumber`, `formatLocalizedDate`, and `formatLocalizedTime` (used in `PatientDetailModal.jsx`, `OfflineSyncQueueModal.jsx`, `pdfExport.js`).
- **Speech & Chatbot Language:** `speechRecognition.js` and `speechSynthesis.js` map `en`/`hi`/`kn`/`mr` to BCP-47 `en-IN`, `hi-IN`, `kn-IN`, `mr-IN`. `HealthAssistantChat.jsx` passes `language` in `POST /api/chat`, and `api/chat.js:240` prepends `[Language: ${lang}]` to the user prompt.
- **Honest Localization Audit:**
  - `scripts/check-i18n.js --strict` reduced hardcoded UI strings across `src/` from **593** (28 files) to **0** JSX/attribute/toast violations.
  - **What remains in English:** Dynamic clinical rationale strings returned by `src/utils/predictionEngine.js` (`whyThisResult`, `category`, `explanations`), static sample patient/hospital proper nouns in `src/data/initialData.js`, and internal `console.*` developer logs.

---

## 11. Database (Cloud PostgreSQL & Local IndexedDB)

### Cloud PostgreSQL Schema (`supabase/migrations/20261028000000_init_chw_schema.sql`)

```mermaid
erDiagram
    profiles ||--o{ patients : "created_by / assigned_chw"
    profiles ||--o| doctors : "profile_id"
    patients ||--o{ visits : "patient_id"
    visits ||--o{ predictions : "visit_id"
    patients ||--o{ counselling_sessions : "patient_id"
    patients ||--o{ referrals : "patient_id"
    visits ||--o{ referrals : "visit_id"
    patients ||--o{ prescriptions : "patient_id"
    doctors ||--o{ prescriptions : "doctor_id"
    patients ||--o{ follow_ups : "patient_id"
    patients ||--o{ vaccinations : "patient_id"
    patients ||--o{ emergency_reports : "patient_id"
    inventory ||--o{ inventory_transactions : "inventory_id"
    profiles ||--o{ chat_logs : "user_id"
    profiles ||--o{ audit_logs : "user_id"
```

| Table | Purpose | Key Columns & Relationships |
| :--- | :--- | :--- |
| `profiles` | Extends `auth.users` with role, status, subcenter | `id` (PK, FK `auth.users`), `role` (`chw`/`supervisor`/`doctor`/`admin`/`patient`), `status` (`pending`/`approved`/`rejected`/`suspended`), `supervisor_id` (self-FK), `language_pref` |
| `patients` | Patient demographics & consent | `id` (UUID PK), `custom_id` (UNIQUE), `name`, `age`, `gender`, `village`, `address`, `phone`, `abha_id` (UNIQUE), `created_by`, `assigned_chw` (FK `profiles`), `deleted_at` |
| `visits` | Append-only longitudinal vital encounters | `id` (PK), `patient_id` (FK `patients`), `chw_id` (FK `profiles`), `systolic`, `diastolic`, `glucose`, `glucose_type`, `bmi`, `symptoms[]`, `risk_level`, `risk_score` |
| `predictions` | Algorithmic risk outputs per visit | `id` (PK), `visit_id` (FK `visits`), `model_name`, `model_version`, `probability`, `features` (JSONB), `evaluation_summary` (JSONB) |
| `counselling_sessions` | ThinkLets session records | `id` (PK), `visit_id` (FK `visits`), `patient_id` (FK `patients`), `chw_id` (FK `profiles`), `thinklet_id`, `language`, `completed_steps[]`, `patient_commitment` |
| `referrals` | Hospital referrals & clinician review | `id` (PK), `visit_id`, `patient_id` (FK), `referring_chw_id`, `hospital_name`, `urgency`, `status` (`Pending`/`Approved`/`Declined`/`Completed`), `reason`, `doctor_notes`, `reviewed_by` |
| `doctors` | Approved clinician directory | `id` (PK), `profile_id` (UNIQUE FK `profiles`), `full_name`, `specialty`, `hospital`, `is_available` |
| `medications` | Reference drug catalog | `id` (PK), `generic_name`, `brand_name`, `category`, `standard_dosage` |
| `prescriptions` | Patient medication orders | `id` (PK), `patient_id` (FK), `doctor_id` (FK `doctors`), `medicine_name`, `dosage`, `frequency`, `taken_today`, `is_active` |
| `follow_ups` | Scheduled CHW recalls | `id` (PK), `patient_id` (FK), `assigned_chw_id`, `due_date`, `status` |
| `vaccinations` | Immunization tracking | `id` (PK), `patient_id` (FK), `vaccine_name`, `dose_number`, `due_date`, `status` |
| `emergency_reports` | Critical incident reports | `id` (PK), `patient_id`, `reporter_id`, `incident_type`, `latitude`, `longitude`, `ambulance_dispatched`, `status` |
| `inventory` & `inventory_transactions` | PHC stock & ledger | `inventory.id` (PK), `item_name`, `quantity`, `reorder_level`; transactions FK `inventory_id` |
| `chat_logs` | Consented AI chat audit | `id` (PK), `user_id`, `language`, `mode`, `user_message`, `bot_response`, `red_flag_detected` |
| `audit_logs` | Immutable security/clinical trail | `id` (PK), `user_id`, `action`, `entity`, `entity_id`, `details` |

- **RLS Policies (Plain Words):**
  - `profiles`: Admins have full access; users can `SELECT` their own row and `INSERT` their own initial row only with `patient`=`approved` or staff=`pending`; supervisors can view assigned CHWs.
  - `patients` & `visits`: Admins have full access; CHWs access only patients/visits they created or are assigned to (`created_by = auth.uid() OR assigned_chw = auth.uid()`); Supervisors view their team's records; Doctors view patients/visits linked to referrals.
  - `referrals`: CHWs manage referrals they created; Doctors view and update all referrals; Supervisors view referrals.
  - `prescriptions`: Viewable by staff; `INSERT`/`UPDATE`/`DELETE` restricted to `doctor` and `admin`.
  - `audit_logs`: Authenticated users can `INSERT`; only `admin` and `supervisor` can `SELECT`; `prevent_audit_log_modification()` blocks all `UPDATE`/`DELETE`.
- **Triggers & Functions:** `set_updated_at_timestamp()`, `current_user_role()`, `handle_new_user()` (on `auth.users`), `enforce_profile_role_security()` (blocks client self-promotion/self-approval), `handle_doctor_approval_provisioning()` (auto-inserts into `public.doctors` when a doctor profile becomes `'approved'`), `prevent_audit_log_modification()`, and `promote_user_to_admin(email)`.
- **Migration Order & Applied Status:** 7 files in `supabase/migrations/` (`20261028000000` -> `20261102000000` -> `20261104000000` -> `20261104010000` -> `20261105000000` -> `20261113000000` -> `20261129000000`). Per project setup, migrations were pushed to the remote Supabase project prior to this documentation pass (exact live remote DB state is unverified from local CLI without running `supabase db remote`).

### Local IndexedDB (`src/lib/db/dexieDb.js`) & Data-Access Layer (`src/lib/db/`)
- **Dexie Databases:** `CHWDatabase` (version 1) instantiates **`CHWToolkitDB`** (real users) and **`CHWToolkitDB_demo`** (demo sessions), routed dynamically via an ES6 `Proxy` (`db`). Stores (12): `patients`, `visits`, `referrals`, `prescriptions`, `counselling_sessions`, `follow_ups`, `vaccinations`, `emergency_reports`, `inventory`, `sync_queue` (`++id, entity, entity_id, operation, created_at, status`), `conflicts`, and `sync_meta`. (Node/Vitest falls back to an in-memory `memoryStore`.)
- **Connection & Fallback (`src/lib/supabaseClient.js` & `src/lib/db/*`):** `supabaseClient.js` validates `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`/`VITE_SUPABASE_PUBLISHABLE_KEY`. Every repository module (`patients.js`, `visits.js`, `referrals.js`, `prescriptions.js`, `counselling.js`, `profiles.js`, `audit.js`, `emergency.js`, `inventory.js`, `vaccinations.js`) tries Supabase first and gracefully falls back to user-scoped `localStorage` / Dexie (`chw_patients_<userId>`) + outbox queuing when offline or unconfigured.

---

## 12. Offline-First, Sync and Encryption

```mermaid
flowchart LR
    UI["CHW Saves Patient / Visit"] --> ENC["encryptSensitiveData (phone, address)"]
    ENC --> IDB["Dexie IndexedDB (CHWToolkitDB)"]
    UI --> Q["enqueueSyncOperation -> sync_queue"]
    Q --> SYNC["executeSync() (Online)"]
    SYNC -->|Success| SUPA["Supabase Postgres (upsert on custom_id/id)"]
    SUPA --> REMOVE["removeSyncQueueItem()"]
    SYNC -->|Error| BACKOFF["markSyncQueueFailed (2^attempts s, max 300s)"]
    SUPA -->|Pull Remote| DIFF{"Local vs Remote differ?"}
    DIFF -->|Yes| CONF["recordConflict() -> OfflineSyncQueueModal"]
    DIFF -->|No| MERGE["Update local cache"]
```

- **PWA & Service Worker (`vite.config.js`, `src/registerServiceWorker.js`):** `vite-plugin-pwa` generates Workbox `sw.js` (`registerType: 'autoUpdate'`), precaching 69 build assets (~2.1 MB) so the app shell, fonts, and JS bundles load offline. `initPWA()` prompts the user in their selected language when a new version is ready.
- **Sync Queue, Idempotency & Backoff (`src/lib/sync/syncEngine.js`):**
  - Demo sessions (`source === 'local_demo'`) never push or pull from Supabase (`syncEngine.js:92-98`).
  - `pushQueueItem(item)` uses idempotent `upsert(..., { onConflict: 'custom_id' })` for patients and `{ onConflict: 'id' }` for visits/referrals/counselling, or soft-delete (`deleted_at`) for `DELETE`.
  - Failed items increment `attempts` and wait `Math.min(300000, Math.pow(2, attempts) * 1000)` ms (2s, 4s, 8s, ... up to 5 minutes) before retrying.
  - **Conflict Detection & Resolution:** During remote pull, if local and remote records diverge, `recordConflict()` stores both versions in Dexie `conflicts`. `OfflineSyncQueueModal.jsx` lets the user choose **Keep Device Record** (`'local'`) or **Accept Hospital Record** (`'remote'`) via `resolveConflict()`.
  - **Sync Status Indicator:** `AppShell.jsx` subscribes via `subscribeSyncStatus()` to display `Online & Synced`, `Syncing...`, `Pending`, or `Offline`.
- **Local Encryption (`src/lib/crypto/encryption.js`):**
  - **Encrypted Fields:** `phone` and `address` on patient records (`dexieDb.js:114-119`).
  - **Algorithm & Key Derivation:** Web Crypto `PBKDF2` (`100,000` iterations, `SHA-256`) derives an `AES-GCM` `256-bit` key with a random 12-byte IV (`iv:ciphertext` Base64).
  - **Storage & Logout:** Device salt is stored in `localStorage('chw_device_salt')`; `activeUserId` and `activeSessionKey` live in **volatile JS memory** and are cleared by `clearUserEncryptionContext()` on logout.
  - **Honest Security Level:** Because `deriveKey()` uses `secret = "user:" + activeUserId` and `salt = deviceSalt + ":" + activeUserId` (`encryption.js:63-64`) rather than a user-memorized PIN/passphrase, **if an attacker has full physical/DevTools access to the unlocked device and knows the user's UUID (from `localStorage` keys) and `chw_device_salt`, they can re-derive the key**. Thus it protects against casual inspection of IndexedDB dumps, not a determined attacker with full device storage access.

---

## 13. Notifications, Referrals, Follow-Ups, Medication, Inventory, Vaccination

| Feature | Status | Implementation & Behavior |
| :--- | :--- | :--- |
| **Notifications** | **Done** (local + browser) | `src/lib/notifications/notificationStore.js` manages per-user notifications in `localStorage` with `dedupeKey` deduplication (`FOLLOW_UP`, `CRITICAL_ALERT`, `MEDICATION_ALERT`, `REFERRAL_UPDATE`). `App.jsx:169-190` generates due follow-up alerts on load; `browserNotifications.js` requests permission and fires OS notifications; `NotificationsDrawer.jsx` handles mark-read/delete/deep-link navigation. |
| **Referrals** | **Done** | Created in `GuidedScreeningWizard.jsx` / `ClinicalDecisionSupportModal.jsx`, persisted via `saveReferral()` (`src/lib/db/referrals.js`) to `public.referrals`, and reviewed in `DoctorPortal.jsx` via `updateReferralStatus()` (`Approved` / `Declined` + `doctor_notes`). |
| **Follow-Ups** | **Partial** | Cloud `follow_ups` table exists (`20261028000000_init_chw_schema.sql:256`) and `predictionEngine.js` computes `followUpDays` (`2`/`7`/`14`/`30`). `App.jsx:169-172` checks `patient.followUpDate`, but there is no standalone `follow_ups` CRUD module in `src/lib/db/`. |
| **Medication** | **Done** | `MedicationTrackerModal.jsx` + `PatientPortal.jsx` + `DoctorPortal.jsx` support prescribing from `SYSTEM_MEDICINES`, logging taken/missed doses, 90-day refills, and visual sun/moon routines (`☀️ ⛅ 🌙`), persisted via `savePrescriptions()` (`src/lib/db/prescriptions.js`). |
| **Inventory** | **Partial (Backend/Fallback only)** | `public.inventory` & `inventory_transactions` tables exist, and `src/lib/db/inventory.js` implements `fetchInventory()` / `updateInventoryStock()` with `localStorage` fallback, but **no portal UI** renders inventory management. |
| **Vaccination** | **Partial (Backend/Fallback only)** | `public.vaccinations` table exists and `src/lib/db/vaccinations.js` implements `fetchVaccinations()` / `updateVaccinationStatus()`, but **no portal UI** renders vaccination schedules. |

---

## 14. Exports and Interoperability

- **PDF Health Passport & Summary Reports (`src/utils/pdfExport.js`):**
  - `exportPatientSummaryPDF(patient, t, language)` and `printPDFReport(title, htmlContent, t, language)` open a print-ready HTML window with `escapeHTML()` XSS sanitization (`&`, `<`, `>`, `"`, `'`), localized headers, and `window.print()`.
- **CSV Exports (`src/utils/pdfExport.js:19-46`):** `exportToCSV(data, filename)` converts tabular patient/population arrays into quoted CSV blobs (used in `SupervisorDashboard.jsx` and `CHWPortal.jsx`).
- **HL7 FHIR R4 Bundle Exporter (`AdminPortal.jsx:81-155`):** Generates a downloadable `Bundle` (`type: "collection"`) containing:
  - `Patient` resource (`identifier`, `name`, `gender`, `telecom`, `address`)
  - Blood Pressure `Observation` (`LOINC 85354-9` panel with `8480-6` systolic `mmHg` and `8462-4` diastolic `mmHg`)
  - Blood Glucose `Observation` (`LOINC 2339-0` in `mg/dL`)
- **ABHA Handling:** `patients.abha_id` (`TEXT UNIQUE`) is defined in SQL (`20261028000000_init_chw_schema.sql:89`) and mapped in `patients.js:90`, **but** there is no ABHA input/format validation in `PatientRegistrationModal.jsx` and no live ABDM/NHA API integration.

---

## 15. Security

- **Authentication & RBAC:** Real users authenticate via Supabase Auth JWTs; `profiles.role` and `profiles.status` are enforced server-side by `handle_new_user()` and `enforce_profile_role_security()` triggers. `RoleGuard.jsx` gates UI portals.
- **Row Level Security (RLS):** Enabled on all 14 core tables (`20261028000000_init_chw_schema.sql:385-398`), scoping CHWs to their own/assigned patients and restricting admin/doctor actions.
- **HTTP Security Headers (`vercel.json:7-41`):** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, `Strict-Transport-Security` (2 years), and a strict `Content-Security-Policy` (`connect-src` limited to `'self'`, `*.supabase.co`, and `generativelanguage.googleapis.com`).
- **Secrets & Input Handling:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are never prefixed with `VITE_` and run only in `api/*.js` / `scripts/`. HTML exports use `escapeHTML()`; `/api/chat` uses `cleanInput()` (600-char cap + injection stripping) and redacts `AIza...` keys from upstream errors.
- **Audit Log:** `audit_logs` is append-only (`prevent_audit_log_modification()` trigger blocks `UPDATE` and `DELETE`).
- **Known Security Weaknesses (Honest Assessment):**
  1. **Spoofable Demo Chat Header:** When `ALLOW_DEMO_CHAT=true` on Vercel, any caller sending `x-chw-demo-session: true` can use `/api/chat` up to the rate limit (close by setting `ALLOW_DEMO_CHAT=false` after viva).
  2. **In-Memory Serverless Rate Limits:** `rateLimitMap` and `demoGlobalCounter` in `api/chat.js` and `deepChecks` in `api/health.js` reset on serverless cold starts and are per-instance.
  3. **Hardcoded Demo Credentials in Bundle when `VITE_DEMO_MODE=true`:** Demo passwords exist in client JS if demo mode is enabled; building with `VITE_DEMO_MODE=false` tree-shakes them out.
  4. **Local Encryption Key Derivation:** IndexedDB PII encryption derives keys from `deviceSalt` + `userId` stored on the device rather than a user-entered PIN.

---

## 16. Testing and Quality

- **Unit Tests (`npm test` -> `vitest run --exclude ui-tests/**`):** **11 test files, 127 tests**, all passing:
  - `api/chat.test.js` (17 tests): auth, demo rejection of context, red flags, Gemini 404/503/timeout fallback, SSE streaming.
  - `api/health.test.js` (3 tests): config & `?deep=1` probe.
  - `src/lib/auth.test.js` (29 tests): demo mode gating, rate limiter, role guard, user-scoped cache isolation.
  - `src/lib/sync/syncEngine.test.js` (14 tests): AES-GCM encryption, key clearing, outbox queuing.
  - `src/lib/chat/chat.test.js` (15 tests): 4-language red-flag detection & consented logging.
  - `src/utils/supabaseErrorMapper.test.js` (14 tests), `src/lib/speech/speech.test.js` (11 tests), `src/lib/notifications/notificationStore.test.js` (10 tests), `src/utils/predictionEngine.test.js` (7 tests), `src/utils/translations.test.js` (5 tests), `src/utils/pdfExport.test.js` (2 tests).
- **Static & i18n Gates:** `npm run check:i18n` (`node scripts/check-i18n.js --strict`, 1,119 keys, 0 hardcoded UI strings) and `npm run lint` (ESLint, 0 errors/warnings).
- **Browser E2E Matrix (`npm run test:ui`):** `ui-tests/responsive-matrix.spec.js` tests 288 viewport/theme/language/surface combinations for overflow, topbar overlap, 48px tap targets, text clipping, and leaked English.
- **What Is NOT Tested:** Live end-to-end Supabase Postgres RLS round-trips against a running cloud instance, real Web Speech microphone/TTS audio playback, real Vercel cold-start deployment smoke tests, and `api/register.js` (has no dedicated `.test.js` file).

---

## 17. Build, Deployment and Configuration

- **Build Pipeline (`package.json`):** `npm run build` runs `prebuild` (`scripts/check-env.mjs` + `scripts/check-i18n.js --strict`), then Vite 8 + Workbox PWA (`dist/` with `sw.js` and `manifest.webmanifest`).
- **Vercel Deployment (`vercel.json`):** Routes `/api/(.*)` to serverless Node functions (`api/chat.js` `maxDuration: 300`) and all other paths to `/index.html` (SPA).
- **Supabase Migrations:** Applied sequentially via `supabase db push` (or Supabase SQL Editor) in timestamp order from `20261028000000` to `20261129000000`.
- **Run From Scratch on a New Machine:**
  1. `git clone <repo-url> && cd chw-major-project`
  2. `npm install`
  3. `cp .env.example .env` and fill `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`), `VITE_DEMO_MODE=true`, and (for local `/api/chat`) `GEMINI_API_KEY`.
  4. Push schema to Supabase: `npx supabase db push` (optional for demo-only offline testing).
  5. Run checks: `npm test`, `npm run lint`, `npm run check:i18n`, `npm run build`.
  6. Start dev server: `npm run dev` (or preview built app: `npm run preview`).

---

## 18. Data Flow Summary

### End-to-End Clinical Walkthrough (Code-Backed)
1. **CHW Logs In:** `SignInPage.jsx` -> `signInWithCredentials()` (`src/lib/auth.js`) -> `supabase.auth.signInWithPassword` -> verifies `public.profiles` (`status === 'approved'`) -> sets `sessionStorage('chw_auth_session')` and `setUserEncryptionContext(user.id)` (`src/lib/crypto/encryption.js`).
2. **Registers Patient & Runs Screening:** `CHWPortal.jsx` opens `GuidedScreeningWizard.jsx` -> captures demographics, vitals (`parseSpokenBloodPressure` if voice-dictated), symptoms, history, lifestyle -> calls `assessPatientRisk()` (`src/utils/predictionEngine.js`) -> produces `evaluation` (`High` or `Critical` triggers `requiresReferral: true`).
3. **Saves Locally & Queues Sync:** `onSavePatient()` in `src/App.jsx` calls `savePatient()` (`src/lib/db/patients.js`) -> encrypts `phone`/`address` via `encryptSensitiveData()` -> stores in Dexie `CHWToolkitDB` (`savePatientLocally`) and queues in `sync_queue` (`enqueueSyncOperation`), while recording a visit (`recordPatientVisit()` in `src/lib/db/visits.js`).
4. **Creates Referral:** In Step 7, CHW clicks **Generate Urgent Hospital Referral** -> `onSaveReferral()` in `App.jsx` -> `saveReferral()` (`src/lib/db/referrals.js`) inserts into `public.referrals` (`status: 'Pending'`).
5. **Syncs to Supabase:** `executeSync()` (`src/lib/sync/syncEngine.js`) pushes queued items via `upsert` to Supabase `patients`, `visits`, and `referrals` when online.
6. **Doctor Reviews:** `DoctorPortal.jsx` loads referred patients via `fetchPatients()` -> Doctor clicks **Approve** -> `updateReferralStatus()` (`referrals.js`) updates `public.referrals` (`status: 'Approved'`, `doctor_notes`, `reviewed_by`, `reviewed_at`) and `logAuditEvent()` (`audit.js`) appends to `audit_logs`.
7. **Patient Views Result & Notifications Fire:** Patient logs into `PatientPortal.jsx` -> `fetchPatients()` loads their latest vitals, risk tier, and prescribed medicines. `App.jsx` checks due `followUpDate` values on load and fires in-app + browser notifications (`notificationStore.js`, `browserNotifications.js`).

### Level-1 Data Flow Mapping

| Level-1 Process | Real Code Files & Modules |
| :--- | :--- |
| **1.0 User Management** | `SignInPage.jsx`, `RoleGuard.jsx`, `src/lib/auth.js`, `src/lib/authRateLimiter.js`, `src/lib/db/profiles.js`, `api/register.js`, `supabase/migrations/*` |
| **2.0 Patient Management** | `PatientRegistrationModal.jsx`, `PatientDetailModal.jsx`, `src/lib/db/patients.js`, `src/lib/db/dexieDb.js`, `src/lib/crypto/encryption.js` |
| **3.0 Health Data Collection** | `GuidedScreeningWizard.jsx`, `VoiceInputButton.jsx`, `src/lib/speech/speechRecognition.js`, `src/lib/db/visits.js` |
| **4.0 AI/ML Processing** | `src/utils/predictionEngine.js`, `PredictionTestLab.jsx`, `api/chat.js`, `src/lib/chat/redFlagDetector.js` |
| **5.0 Decision Support & Counselling** | `ClinicalDecisionSupportModal.jsx`, `ThinkLetsCounsellingModal.jsx`, `src/data/counsellingScripts.js`, `src/lib/speech/speechSynthesis.js`, `src/lib/db/counselling.js` |
| **6.0 Referral & Follow-up Management** | `DoctorPortal.jsx`, `SupervisorDashboard.jsx`, `MedicationTrackerModal.jsx`, `src/lib/db/referrals.js`, `src/lib/db/prescriptions.js`, `src/lib/notifications/notificationStore.js` |

---

## 19. Honest Gap List

| Feature / Claim | What the Code Really Does | Status |
| :--- | :--- | :--- |
| **AI/ML Prediction (Ensemble, Logistic Regression, Decision Tree)** | Deterministic, hand-weighted clinical rules and formulas in `src/utils/predictionEngine.js`. No model is trained on real patient datasets; `LOGISTIC_FORMULA` uses an unscaled intercept (`-3.5`). | **Partial (Rules-based, not trained)** |
| **Offline-First** | Workbox PWA precaches 69 assets; Dexie (`CHWToolkitDB` / `CHWToolkitDB_demo`) stores records and queues outbox mutations with exponential backoff and conflict resolution. | **Done** |
| **Multilingual (EN/HI/KN/MR)** | 1,119 UI keys, ThinkLets scripts, red-flag detector, STT/TTS, and `Intl` date/number formatting across all 4 languages (`check-i18n.js --strict` = 0 UI strings). Dynamic `predictionEngine.js` rationale text and `initialData.js` sample names remain English. | **Done (UI & Counselling); Partial (CDSS narrative)** |
| **ABHA Integration** | `abha_id` column exists in `patients` SQL table and `patients.js` mapper; no UI input, format validation, or live ABDM/NHA API calls exist. | **Not Implemented (Schema column only)** |
| **OCR Prescription Scanning** | `PatientPortal.jsx` (`handleSimulateScan`) runs a 1.2s `setTimeout` returning 2 hardcoded medicines; no camera/Tesseract/Vision OCR exists. | **Demo Only (Simulated)** |
| **HL7 FHIR R4 Export** | `AdminPortal.jsx` (`handleExportFHIR`) generates valid FHIR R4 JSON `Bundle` with `Patient` and LOINC `Observation` (`85354-9`, `8480-6`, `8462-4`, `2339-0`) resources. | **Done** |
| **Encryption at Rest** | `encryption.js` encrypts `phone` and `address` in IndexedDB using PBKDF2 + AES-GCM 256; key derives from `deviceSalt` + `userId` on the device rather than a user-entered PIN. | **Done (Basic device-level obfuscation)** |
| **Role-Based Access Control (RBAC)** | Enforced via PostgreSQL RLS, `SECURITY DEFINER` triggers, `auth.js` profile checks, and `RoleGuard.jsx`. | **Done** |
| **Inventory & Vaccinations** | SQL tables and `src/lib/db/{inventory,vaccinations}.js` exist, but there is no UI in any portal. | **Partial (No UI)** |
| **Admin CDSS Threshold Sliders** | `AdminPortal.jsx` `mlThresholds` sliders update local React state only and do not alter `predictionEngine.js`. | **Unfinished** |

---

## 20. Viva Preparation (25 Examiner Questions & Answers)

1. **Q: Which ML algorithm do you use, and was it trained on a dataset?**  
   **A:** It is **not** a trained ML model. `src/utils/predictionEngine.js` implements a deterministic, guideline-informed Clinical Decision Support System (aligned with AHA 2017, ADA 2024, and WHO PEN) with three configurable scoring formulas: Guideline Ensemble, Logistic Risk Formula, and Hierarchical Decision Tree.

2. **Q: Why use a deterministic rule engine instead of a trained neural network?**  
   **A:** Rural clinical triage requires 100% deterministic, explainable outputs (`whyThisResult` and per-feature contributions) that work offline in the browser with zero risk of hallucinated or uncalibrated predictions.

3. **Q: Why did you choose React 19 and Vite 8?**  
   **A:** React provides modular component reuse across 5 portals and `React.lazy` code-splitting; Vite provides fast ESM builds, Rollup tree-shaking (stripping demo credentials when `VITE_DEMO_MODE=false`), and `vite-plugin-pwa` integration.

4. **Q: Why Supabase (PostgreSQL) instead of Firebase?**  
   **A:** Healthcare data is inherently relational (`patients` -> `visits` -> `predictions` -> `referrals`). PostgreSQL foreign keys, `SECURITY DEFINER` signup triggers, and Row Level Security (`auth.uid()`) enforce strict multi-role access at the database layer.

5. **Q: Where is patient data stored?**  
   **A:** For real users, in **Supabase PostgreSQL** (cloud) and **Dexie IndexedDB (`CHWToolkitDB`)** + scoped `localStorage` (device). For demo users, strictly in an isolated **`CHWToolkitDB_demo`** IndexedDB database that never syncs to the cloud.

6. **Q: How does offline sync work?**  
   **A:** Mutations save to Dexie first and append to `sync_queue`. When online, `executeSync()` (`syncEngine.js`) pushes items idempotently via `upsert` with exponential backoff (`2^attempts` seconds, capped at 300s) and detects conflicts on remote pull.

7. **Q: How are sync conflicts resolved?**  
   **A:** Divergent records are saved in Dexie's `conflicts` store and surfaced in `OfflineSyncQueueModal.jsx`, where the CHW chooses **Keep Device Record** or **Accept Hospital Record** (`resolveConflict()`).

8. **Q: How is patient data protected on the device?**  
   **A:** `src/lib/crypto/encryption.js` encrypts `phone` and `address` in IndexedDB using Web Crypto `PBKDF2` (100k SHA-256) + `AES-GCM 256`, clearing the volatile session key on logout (`clearUserEncryptionContext()`). Honestly, because the key derives from `userId` and `localStorage` salt rather than a user PIN, it protects against casual DB inspection rather than full physical device compromise.

9. **Q: How do you prevent a user from signing up as an Admin or approving themselves?**  
   **A:** `supabase/migrations/20261129000000_validate_signup_role.sql` (`handle_new_user`) rejects unknown/admin roles on signup and forces staff (`chw`, `doctor`, `supervisor`) to `'pending'`, while `enforce_profile_role_security()` prevents clients from updating their own `role` or `status`.

10. **Q: How does the AI Chatbot stay safe for medical queries?**  
    **A:** `src/lib/chat/redFlagDetector.js` runs deterministically in all 4 languages **before** Gemini, prioritizing pregnancy pre-eclampsia and cardiac/stroke signs to return immediate 108 ambulance alerts. Gemini is also constrained by `buildSystemPrompt()` not to diagnose or prescribe doses.

11. **Q: What happens when Gemini API is down or offline?**  
    **A:** We removed the old offline chatbot fallback so the app never invents medical advice. `api/chat.js` retries once with `gemini-3.7-flash` on `404`/`429`/`503`/timeout, and if still failing, returns an explicit structured error (`503`, `429`, `502`/`504`).

12. **Q: How do you protect `GEMINI_API_KEY`?**  
    **A:** It is stored only in Vercel server environment variables (never prefixed with `VITE_`), read exclusively inside `api/chat.js` and `api/health.js`, and redacted (`AIza...`) from error logs.

13. **Q: How does multilingual support work offline?**  
    **A:** `en.js`, `hi.js`, `kn.js`, and `mr.js` (1,119 keys each) are bundled into the app, and `@fontsource/noto-sans-kannada` + `@fontsource/noto-sans-devanagari` are precached by Workbox so all 4 scripts render offline.

14. **Q: How do you prevent missing or English-leaked translations?**  
    **A:** `npm run check:i18n` (`scripts/check-i18n.js --strict`) runs in `prebuild` to enforce 100% key parity, non-English distinctness, no `???` corruption, and zero hardcoded UI strings in `src/`.

15. **Q: How does voice input work for vitals?**  
    **A:** `speechRecognition.js` uses the browser Web Speech API (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`) and `parseSpokenBloodPressure()` to extract systolic/diastolic pairs like `"130 by 85"` into form fields.

16. **Q: What are ThinkLets in this project?**  
    **A:** Structured, step-by-step multilingual counselling scripts (`src/data/counsellingScripts.js`) with patient-vital interpolation (`[Glucose]`, `[BP_Systolic]`), Web Speech TTS audio (`speechSynthesis.js`), and session logging to `counselling_sessions`.

17. **Q: How is FHIR interoperability implemented?**  
    **A:** `AdminPortal.jsx` (`handleExportFHIR`) exports an HL7 FHIR R4 `collection` Bundle containing `Patient` and `Observation` resources with standard LOINC codes (`85354-9`, `8480-6`, `8462-4`, `2339-0`).

18. **Q: What is real vs. simulated in the Patient Portal?**  
    **A:** Medication adherence toggling and AI chat are real; the **OCR Prescription Digitizer** (`PatientPortal.jsx:91-105`) is a simulated 1.2s demo returning two sample drugs.

19. **Q: How do Doctors see patients under RLS?**  
    **A:** Doctors do not see all community patients; RLS policies in `20261028000000_init_chw_schema.sql:428-433` allow Doctors to `SELECT` only patients and visits that have a linked row in `public.referrals`.

20. **Q: What happens when an Admin approves a Doctor?**  
    **A:** The PostgreSQL trigger `trg_doctor_approval_provisioning` (`20261104000000_auth_rls_hardening.sql:15-39`) automatically inserts/updates a row in `public.doctors`.

21. **Q: How do you verify responsive design and accessibility?**  
    **A:** `ui-tests/responsive-matrix.spec.js` runs Playwright across 288 combinations (`360/390/768/1280px` × `light/dark` × `en/hi/kn/mr` × 9 surfaces) checking for horizontal overflow, topbar overlap, `<48px` tap targets, and clipped text.

22. **Q: Why is `audit_logs` called immutable?**  
    **A:** `prevent_audit_log_modification()` (`20261104000000_auth_rls_hardening.sql:58-68`) raises a PostgreSQL exception on any `UPDATE` or `DELETE` attempt on `public.audit_logs`.

23. **Q: What is the difference between `CHWToolkitDB` and `CHWToolkitDB_demo`?**  
    **A:** `dexieDb.js` uses a JS `Proxy` to route real Supabase sessions to `CHWToolkitDB` and demo persona sessions to `CHWToolkitDB_demo`, ensuring zero demo data contamination.

24. **Q: What happens if a CHW enters a wrong password 5 times?**  
    **A:** `authRateLimiter.js` enforces a 60-second client-side lockout for that normalized email (`chw_auth_attempts_<email>` in `sessionStorage`), complementing Supabase's server-side rate limits.

25. **Q: What are the top 3 future improvements you would add next?**  
    **A:** (1) Wire `AdminPortal` `mlThresholds` into `predictionEngine.js` and calibrate/train the logistic model on real clinical data; (2) replace the simulated OCR tab with real Vision/Tesseract extraction and add live ABDM ABHA verification; (3) add UI screens for `inventory` and `vaccinations` tables and use a distributed store (Vercel KV/Redis) for serverless rate limiting.
