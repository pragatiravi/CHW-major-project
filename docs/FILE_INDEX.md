# CHW Healthcare Toolkit — Complete File Index

This index documents every source, API, database migration, script, and root configuration file in `e:\chw-major-project`, based strictly on direct inspection of the codebase.

---

## 1. Root Configuration & Documentation Files

| Path | What It Does | Key Functions / Exports / Settings | Used By |
| :--- | :--- | :--- | :--- |
| `index.html` | HTML5 entry template with regional font preconnects & `#root` mount | `<div id="root" class="theme-light">`, loads `/src/main.jsx` | Vite build & browser entry |
| `package.json` | Project metadata, scripts (`dev`, `prebuild`, `build`, `lint`, `test`, `test:ui`, `check:i18n`, `preview`), and npm dependencies | React 19, Vite 8, Dexie 4, Supabase JS, Vitest 4, Playwright 1.65 | npm / Node tooling |
| `vite.config.js` | Vite build config, custom `/api/chat` dev middleware, and PWA Workbox service worker config | `vercelApiDevPlugin()`, `VitePWA({ registerType: 'autoUpdate' })` | `npm run dev`, `npm run build` |
| `vercel.json` | Vercel deployment config: serverless timeout, security headers (CSP, HSTS, X-Frame-Options), SPA rewrites | `api/chat.js` `maxDuration: 300`, `/api/*` + SPA fallback rewrites | Vercel hosting |
| `eslint.config.js` | ESLint flat configuration for JS/JSX | React Hooks & React Refresh lint rules | `npm run lint` |
| `playwright.config.js` | Playwright browser test configuration (Chromium 1243, `127.0.0.1:4173` preview server) | `defineConfig`, `webServer` running `npm run preview` | `npm run test:ui` |
| `.env.example` | Environment variable template (Supabase, Demo Mode, Gemini AI, Service Role) | `VITE_SUPABASE_URL`, `VITE_DEMO_MODE`, `GEMINI_API_KEY`, etc. | Developer setup |
| `.gitignore` | Git ignore rules excluding `node_modules`, `dist`, `.env`, `artifacts` | Protects secrets and build outputs | Git |
| `README.md` | High-level project readme | Overview & quickstart | Developers |
| `TEST_AND_SECURITY_MANUAL.md` | Testing and security verification notes | Manual test & security checklists | QA / Examiners |
| `TRANSLATION_REVIEW.md` | Clinical glossary for native ASHA/ANM review (EN/HI/KN/MR) | Chronic disease, red-flag, ThinkLets & UI terminology tables | Translators / Medical Officers |
| `VIVA_CHEAT_SHEET.md` | Existing quick viva reference notes | Summary talking points | Project team |

---

## 2. Entry Points & Core Styling (`src/`)

| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/main.jsx` | React application bootstrap; loads local `@fontsource` Kannada/Devanagari fonts, CSS, and registers PWA | `initPWA()`, `createRoot(...).render(<App />)` | `index.html` |
| `src/App.jsx` | Root state orchestrator, lazy-loaded portal router, session restoration, offline sync, and notification triggers | `App()`, `AppContent()`, `PortalFallback()` | `src/main.jsx` |
| `src/index.css` | Design-system CSS variables (light/dark tokens, spacing, typography, z-index), layout classes, component styles | CSS custom properties (`--primary`, `--primary-text`, etc.) | `src/main.jsx` |
| `src/App.css` | Legacy starter stylesheet | Base CSS rules | Retained in `src/` (not imported by `main.jsx`) |
| `src/registerServiceWorker.js` | Registers `virtual:pwa-register` service worker and manages `beforeinstallprompt` PWA install banner | `initPWA()`, `subscribeToInstallPrompt()`, `promptPWAInstall()` | `src/main.jsx`, `AppShell.jsx` |

---

## 3. UI Components (`src/components/`)

### 3.1 Layout, Auth & Public
| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/components/layout/AppShell.jsx` | Authenticated workspace shell: top bar, collapsible role sidebar, offline/cloud indicator, demo banner, user menu | `AppShell()` | `src/App.jsx` |
| `src/components/public/LandingPage.jsx` | Public marketing/overview page with hero, 5-role overview, and sign-in/demo entry | `LandingPage()` | `src/App.jsx` |
| `src/components/auth/SignInPage.jsx` | Sign-in, registration, forgot/reset password, email resend, and demo persona login | `SignInPage()` | `src/App.jsx` |
| `src/components/auth/RoleGuard.jsx` | Enforces `user.status === 'approved'` and role matching before rendering any portal | `RoleGuard()` | `src/App.jsx` |

### 3.2 Role Portals & Sub-views
| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/components/chw/CHWPortal.jsx` | CHW field dashboard: KPIs, patient table, screening/registration/meds/counselling/sync/map triggers | `CHWPortal()` | `src/App.jsx` |
| `src/components/doctor/DoctorPortal.jsx` | Medical Officer triage queue: approve/decline referrals, prescribe medications, inspect patient details | `DoctorPortal()` | `src/App.jsx` |
| `src/components/patient/PatientPortal.jsx` | Patient personal health passport, daily medication adherence toggle, SOS button, simulated OCR tab, AI chat link | `PatientPortal()` | `src/App.jsx` |
| `src/components/supervisor/SupervisorDashboard.jsx` | Team supervision: cohort risk filtering, CSV/PDF population reports, CHW caseloads, staff approval | `SupervisorDashboard()` | `src/App.jsx` |
| `src/components/supervisor/AnalyticsCharts.jsx` | Visual disease prevalence breakdown, age demographics, and CHW caseload cards | `AnalyticsCharts()` | `SupervisorDashboard.jsx` |
| `src/components/admin/AdminPortal.jsx` | System governance: cohort/facility metrics, `/api/health?deep=1` Gemini tester, user role/status table, hospital registry, CDSS threshold sliders, FHIR R4 export, audit log | `AdminPortal()` | `src/App.jsx` |
| `src/components/admin/PredictionTestLab.jsx` | Regression & live sandbox UI for testing all 3 risk algorithms against 5 clinical benchmark profiles | `PredictionTestLab()` | `AdminPortal.jsx` |
| `src/components/maps/NearbyHospitalsMap.jsx` | Directory/cards of PHC/CHC/District hospitals with bed availability, specialties, and emergency routes | `NearbyHospitalsMap()` | `CHWPortal.jsx` |

### 3.3 Clinical Modals & Chat
| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/components/chw/GuidedScreeningWizard.jsx` | 7-step screening wizard (patient, vitals + voice BP/glucose, symptoms, history, lifestyle, CDSS result, actions) | `GuidedScreeningWizard()` | `CHWPortal.jsx` |
| `src/components/chw/PatientRegistrationModal.jsx` | Single-form patient registration/edit with voice input, BMI calculation, and CDSS risk scoring | `PatientRegistrationModal()` | `CHWPortal.jsx` |
| `src/components/chw/ClinicalDecisionSupportModal.jsx` | Interactive CDSS modal allowing model switching (Ensemble / Logistic / Decision Tree) and referral dispatch | `ClinicalDecisionSupportModal()` | `CHWPortal.jsx`, `PatientDetailModal.jsx` |
| `src/components/chw/MedicationTrackerModal.jsx` | Prescribe medicines, log taken/missed doses, authorize 90-day refills, and display visual sun/moon schedules | `MedicationTrackerModal()` | `CHWPortal.jsx`, `DoctorPortal.jsx` |
| `src/components/chw/ThinkLetsCounsellingModal.jsx` | Multilingual ThinkLets counselling player with Web Speech TTS, speed control, step tracking, and session notes | `ThinkLetsCounsellingModal()` | `CHWPortal.jsx` |
| `src/components/chw/OfflineSyncQueueModal.jsx` | View pending Dexie outbox queue, resolve local vs remote sync conflicts, trigger manual sync, export/restore JSON backup | `OfflineSyncQueueModal()` | `CHWPortal.jsx` |
| `src/components/shared/PatientDetailModal.jsx` | Slide-over patient drawer (overview, longitudinal DB visit trends, medications, counselling, referrals, reports, PDF passport) | `PatientDetailModal()` | `CHWPortal.jsx`, `DoctorPortal.jsx`, `SupervisorDashboard.jsx` |
| `src/components/chat/HealthAssistantChat.jsx` | AI Health Assistant UI: streams `/api/chat` SSE responses, renders red-flag 108 emergency cards, TTS/STT support, chat consent toggle | `HealthAssistantChat()` | `CHWPortal.jsx`, `PatientPortal.jsx`, `AppShell.jsx` |

### 3.4 Shared UI & Accessibility Utilities
| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/components/shared/ui/Primitives.jsx` | Normalized accessible UI primitives (`min-height: 48px`) | `Button`, `Input`, `Select`, `Textarea`, `SegmentedControl`, `Card`, `Badge`, `Modal`, `Table`, `EmptyState`, `ErrorState` | `SignInPage.jsx`, portals, modals |
| `src/components/shared/ui/index.js` | Barrel export for UI primitives, `SkeletonLoader`, `ToastProvider`, `ErrorBoundary` | Re-exports UI primitives | Shared components |
| `src/components/shared/LanguageContext.jsx` | React context managing `en`/`hi`/`kn`/`mr`, `localStorage` persistence (`chw_app_language`), `<html lang>` and `document.title` sync | `LanguageProvider`, `useLanguage()`, `AVAILABLE_LANGUAGES` | `App.jsx` & all UI components |
| `src/components/shared/LanguageSwitcher.jsx` | Segmented pill or dropdown language switcher (48px targets) | `LanguageSwitcher()` | `AppShell.jsx`, `SignInPage.jsx`, `LandingPage.jsx` |
| `src/components/shared/ToastContainer.jsx` | Toast notification context & stack (`success`, `info`, `warning`, `error`) | `ToastProvider`, `useToast()` | `App.jsx` & all components |
| `src/components/shared/NotificationsDrawer.jsx` | Slide-over drawer for follow-up, referral, and critical clinical notifications + browser notification permission toggle | `NotificationsDrawer()` | `App.jsx` |
| `src/components/shared/VoiceInputButton.jsx` | Microphone button wrapping Web Speech Recognition for dictating text or BP/glucose numbers | `VoiceInputButton()` | `PatientRegistrationModal.jsx`, `GuidedScreeningWizard.jsx`, `HealthAssistantChat.jsx` |
| `src/components/shared/SkeletonLoader.jsx` | Animated loading placeholders | `SkeletonCard`, `SkeletonTable` | Portals & UI barrel |
| `src/components/shared/ErrorBoundary.jsx` | React error boundary with localized crash recovery & session reset | `ErrorBoundary` | `App.jsx` |

---

## 4. Static Clinical Data (`src/data/`)

| Path | What It Does | Key Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/data/initialData.js` | Seeded demo hospitals, sample patients, CHW roster, audit logs, sync logs, and standard medicine presets | `INITIAL_HOSPITALS`, `INITIAL_PATIENTS`, `INITIAL_CHWS`, `INITIAL_AUDIT_LOGS`, `SYSTEM_MEDICINES` | `patients.js`, `AdminPortal.jsx`, `NearbyHospitalsMap.jsx`, `MedicationTrackerModal.jsx` |
| `src/data/counsellingScripts.js` | ThinkLets structured counselling scripts across `en`, `kn`, `hi`, `mr` | `LOCALIZED_SCRIPTS`, `getLocalizedThinkLetsScripts()` | `ThinkLetsCounsellingModal.jsx`, `translations.test.js` |

---

## 5. Core Libraries: Auth, Crypto, DB, Sync, Chat, Speech, Notifications (`src/lib/`)

| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/lib/supabaseClient.js` | Initializes Supabase client from `VITE_SUPABASE_URL` + anon/publishable key with URL/key validation | `supabase`, `isSupabaseConfigured`, `getSupabaseDiagnostics()`, `sanitizeEnvValue()` | `auth.js`, `src/lib/db/*`, `syncEngine.js` |
| `src/lib/auth.js` | Full auth lifecycle: sign-in, sign-up, demo mode gating, session restore, password reset, email resend, role guard | `signInWithCredentials()`, `signUpWithCredentials()`, `restoreAuthenticatedUser()`, `signOutAuthenticatedUser()`, `verifyRoleAccess()`, `isDemoModeActive()`, `DEMO_CREDENTIALS` | `App.jsx`, `SignInPage.jsx`, `RoleGuard.jsx` |
| `src/lib/authRateLimiter.js` | Client-side brute-force lockout (5 failed attempts -> 60s lockout in `sessionStorage` / memory) | `getLockoutStatus()`, `recordFailedAttempt()`, `resetFailedAttempts()` | `auth.js` |
| `src/lib/medicalOfficerData.js` | Local static helper data for Medical Officer triage view | Medical Officer helper constants | `DoctorPortal.jsx` |
| `src/lib/crypto/encryption.js` | Web Crypto PBKDF2 (100k SHA-256) + AES-GCM 256 encryption for local PII (`phone`, `address`) | `encryptSensitiveData()`, `decryptSensitiveData()`, `setUserEncryptionContext()`, `clearUserEncryptionContext()`, `deriveKey()` | `dexieDb.js`, `auth.js` |
| `src/lib/db/dexieDb.js` | Dexie IndexedDB wrapper with isolated `CHWToolkitDB` (real) vs `CHWToolkitDB_demo` (demo) + Node memory fallback | `CHWDatabase`, `db`, `realDb`, `demoDb`, `resetDemoData()`, `savePatientLocally()`, `getLocalPatientsFromDB()`, `enqueueSyncOperation()`, `getPendingSyncQueue()`, `recordConflict()`, `resolveConflict()` | `patients.js`, `syncEngine.js`, `OfflineSyncQueueModal.jsx`, `App.jsx` |
| `src/lib/db/index.js` | Barrel export of all domain DB modules | Re-exports `patients`, `visits`, `referrals`, `prescriptions`, `counselling`, `audit`, `vaccinations`, `emergency`, `inventory`, `profiles` | `App.jsx`, modals |
| `src/lib/db/patients.js` | Patient CRUD with Supabase + per-user `localStorage` + Dexie outbox queuing | `fetchPatients()`, `savePatient()`, `deletePatient()` | `App.jsx`, `auth.test.js` |
| `src/lib/db/visits.js` | Longitudinal visit recording & history fetching | `recordPatientVisit()`, `fetchVisitsForPatient()`, `fetchPatientVisitHistory()` | `patients.js`, `PatientDetailModal.jsx` |
| `src/lib/db/referrals.js` | Hospital referral creation & doctor status updates | `saveReferral()`, `updateReferralStatus()` | `App.jsx` |
| `src/lib/db/prescriptions.js` | Prescription persistence & adherence updates | `savePrescriptions()` | `App.jsx` |
| `src/lib/db/counselling.js` | ThinkLets session persistence to `counselling_sessions` | `saveCounsellingSession()` | `App.jsx` |
| `src/lib/db/profiles.js` | Fetch single user profile, list all profiles (admin), update role/status | `fetchUserProfile()`, `fetchAllProfiles()`, `updateProfileRoleAndStatus()` | `auth.js`, `AdminPortal.jsx`, `SupervisorDashboard.jsx` |
| `src/lib/db/audit.js` | Append-only audit event logger (Supabase `audit_logs` + local fallback) | `logAuditEvent()`, `fetchAuditLogs()` | `App.jsx` |
| `src/lib/db/emergency.js` | Emergency incident reporting & status fetching | `fetchEmergencyReports()`, `reportEmergency()` | Emergency workflows |
| `src/lib/db/inventory.js` | PHC/Subcenter stock fetching with local fallback | `fetchInventory()`, `updateInventoryStock()` | Inventory data access |
| `src/lib/db/vaccinations.js` | Immunization schedule fetching & status updates | `fetchVaccinations()`, `updateVaccinationStatus()` | Vaccination data access |
| `src/lib/sync/syncEngine.js` | Bidirectional outbox push (exponential backoff) & remote pull with conflict detection | `executeSync()`, `initSyncEngine()`, `subscribeSyncStatus()`, `getSyncStatusSnapshot()` | `App.jsx`, `AppShell.jsx`, `syncEngine.test.js` |
| `src/lib/chat/redFlagDetector.js` | Deterministic 4-language emergency & pre-eclampsia red-flag detector | `detectClinicalRedFlag()`, `RED_FLAG_CATEGORIES` | `api/chat.js`, `HealthAssistantChat.jsx`, `chat.test.js` |
| `src/lib/chat/chatLogger.js` | Logs consented chat interactions to Supabase `chat_logs` | `logChatInteraction()` | `HealthAssistantChat.jsx`, `chat.test.js` |
| `src/lib/notifications/notificationStore.js` | Per-user `localStorage` notification store (add, deduplicate, read, delete, clear) | `loadNotifications()`, `addNotification()`, `markNotificationRead()`, `clearAllNotifications()` | `App.jsx`, `notificationStore.test.js` |
| `src/lib/notifications/browserNotifications.js` | Browser Notification API permission & dispatch helper | `getNotificationPermissionState()`, `requestNotificationPermission()`, `showBrowserNotification()` | `App.jsx` |
| `src/lib/speech/speechRecognition.js` | Web Speech API STT (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`) + spoken BP parser (`"130 by 85"`) | `startVoiceRecognition()`, `stopVoiceRecognition()`, `parseSpokenBloodPressure()`, `isSpeechRecognitionSupported()` | `VoiceInputButton.jsx`, `GuidedScreeningWizard.jsx`, `PatientRegistrationModal.jsx` |
| `src/lib/speech/speechSynthesis.js` | Web Speech API TTS with native regional voice detection & fallback warning | `speakText()`, `stopSpeech()`, `hasNativeVoiceForLanguage()`, `getBestVoiceForLanguage()` | `ThinkLetsCounsellingModal.jsx`, `HealthAssistantChat.jsx` |

---

## 6. Utilities & Multilingual Dictionaries (`src/utils/`)

| Path | What It Does | Key Functions / Exports | Used By |
| :--- | :--- | :--- | :--- |
| `src/utils/predictionEngine.js` | Deterministic CDSS engine with 3 scoring formulas + 5 benchmark test cases | `assessPatientRisk()`, `RISK_SCORING_MODELS`, `RISK_LEVELS`, `CLINICAL_BENCHMARK_TEST_CASES`, `ALGORITHM_METADATA` | `GuidedScreeningWizard.jsx`, `PatientRegistrationModal.jsx`, `ClinicalDecisionSupportModal.jsx`, `PredictionTestLab.jsx` |
| `src/utils/supabaseErrorMapper.js` | Maps Supabase Auth error codes/messages into localized EN/KN/HI/MR messages | `mapSupabaseAuthError()` | `SignInPage.jsx`, `supabaseErrorMapper.test.js` |
| `src/utils/pdfExport.js` | HTML-escaped printable PDF Health Passport / summary reports & RFC-style CSV downloader | `exportToCSV()`, `printPDFReport()`, `exportPatientSummaryPDF()`, `escapeHTML()` | `PatientDetailModal.jsx`, `SupervisorDashboard.jsx`, `CHWPortal.jsx` |
| `src/utils/localeFormat.js` | Locale-aware date, time, and number formatting (`en-IN`, `hi-IN`, `kn-IN`, `mr-IN`) | `getIntlLocale()`, `formatLocalizedNumber()`, `formatLocalizedDate()`, `formatLocalizedTime()` | `PatientDetailModal.jsx`, `OfflineSyncQueueModal.jsx` |
| `src/utils/translations.js` | Re-exports modular translation dictionaries | `TRANSLATIONS` | `LanguageContext.jsx`, `ErrorBoundary.jsx` |
| `src/utils/translations/index.js` | Combines `en`, `kn`, `hi`, `mr` dictionaries | `TRANSLATIONS` | `src/utils/translations.js` |
| `src/utils/translations/{en,hi,kn,mr}.js` | Complete UI translation dictionaries (1,119 keys each) | Default export object of translated UI strings | `translations/index.js`, `scripts/check-i18n.js` |

---

## 7. Unit Tests (`src/**/*.test.js`, `api/*.test.js`) & UI Tests (`ui-tests/`)

| Path | What It Tests | Key Test Suites |
| :--- | :--- | :--- |
| `src/utils/predictionEngine.test.js` | All 5 clinical benchmark profiles & feature explanations | `CLINICAL_BENCHMARK_TEST_CASES` validation |
| `src/utils/supabaseErrorMapper.test.js` | Supabase error code/message mapping across 4 languages | 14 error mapping tests |
| `src/utils/translations.test.js` | 100% key parity, distinctness from English, and ThinkLets script parity | 5 i18n parity tests |
| `src/utils/pdfExport.test.js` | `escapeHTML()` XSS escaping | 2 sanitization tests |
| `src/lib/auth.test.js` | Demo gating, credential normalization, rate limiter, role guard, user-scoped patient cache isolation | 29 auth & isolation tests |
| `src/lib/sync/syncEngine.test.js` | AES-GCM encryption, per-user key derivation, logout key clearing, Dexie outbox queuing | 14 sync & crypto tests |
| `src/lib/chat/chat.test.js` | 4-language red-flag detection, pre-eclampsia priority, consented chat logging | 15 chat safety tests |
| `src/lib/notifications/notificationStore.test.js` | Deduplication, read/unread state, per-user isolation | 10 notification tests |
| `src/lib/speech/speech.test.js` | Spoken BP parsing & speech language mapping | 11 speech tests |
| `api/chat.test.js` | `/api/chat` auth, demo mode, input cleaning, Gemini retry/fallback, SSE streaming, error classification | 17 serverless tests |
| `api/health.test.js` | `/api/health` config status & deep Gemini probe diagnostics | 3 health endpoint tests |
| `ui-tests/responsive-matrix.spec.js` | Playwright 288-combo matrix (4 widths × 2 themes × 4 languages × 9 surfaces) checking overflow, overlap, 48px targets, clipping, leaked English | `responsive visual and accessibility matrix` |

---

## 8. Serverless API (`api/`), Supabase (`supabase/`), Scripts (`scripts/`) & Public (`public/`)

| Path | What It Does | Key Functions / Purpose |
| :--- | :--- | :--- |
| `api/chat.js` | Vercel `POST /api/chat` serverless proxy: auth, rate limit, input cleaning, red-flag short-circuit, Gemini API + `gemini-3.7-flash` fallback, SSE streaming | `handler()`, `cleanInput()`, `buildSystemPrompt()`, `isRateLimited()`, `isDemoRateLimited()` |
| `api/health.js` | Vercel `GET /api/health` diagnostics + rate-limited `?deep=1` Gemini probe | `handler()`, `deepRateLimited()` |
| `api/register.js` | Vercel `POST /api/register` server-side signup using `SUPABASE_SERVICE_ROLE_KEY` (auto-confirm) or anon key | `handler()`, `sanitize()` |
| `supabase/migrations/20261028000000_init_chw_schema.sql` | Base PostgreSQL schema (14 tables), triggers, indexes, and RLS policies | `profiles`, `patients`, `visits`, `predictions`, `counselling_sessions`, `referrals`, `doctors`, `medications`, `prescriptions`, `follow_ups`, `vaccinations`, `emergency_reports`, `inventory`, `inventory_transactions`, `chat_logs`, `audit_logs` |
| `supabase/migrations/20261102000000_auth_hardening.sql` | Adds `'patient'` role, `enforce_profile_role_security()`, staff=`pending` vs patient=`approved` | Hardens privilege escalation |
| `supabase/migrations/20261104000000_auth_rls_hardening.sql` | Doctor auto-provisioning trigger, immutable `audit_logs` trigger, `promote_user_to_admin()` | `handle_doctor_approval_provisioning()`, `prevent_audit_log_modification()` |
| `supabase/migrations/20261104010000_auth_auto_confirm_and_approval.sql` | Temporary auto-confirm & auto-approve trigger (later superseded by `20261105000000`) | Superseded auth trigger |
| `supabase/migrations/20261105000000_auth_signup_policy.sql` | Drops auto-confirm trigger; restores staff=`pending` / patient=`approved` | Restores intended signup lifecycle |
| `supabase/migrations/20261113000000_auth_self_heal_and_resilience.sql` | Phone `unique_violation` exception handling in `handle_new_user()` + authenticated self-heal `INSERT` policy | Signup resilience |
| `supabase/migrations/20261129000000_validate_signup_role.sql` | Rejects unknown signup roles via `RAISE EXCEPTION` in `handle_new_user()` | Strict role allowlist |
| `supabase/seed.sql` | Sample SQL seed data for demo/local testing | Sample patients, visits, medications |
| `scripts/check-env.mjs` | Pre-build check verifying `VITE_SUPABASE_URL` & Supabase keys | `prebuild` guard |
| `scripts/check-i18n.js` | Automated i18n parity, corruption (`???`), and `--strict` hardcoded string scanner | `npm run check:i18n` |
| `scripts/seed-users.js` | CLI script using `SUPABASE_SERVICE_ROLE_KEY` to provision demo users in Supabase Auth | Admin CLI seeding |
| `scripts/generate-icons.js` | Generates PWA icons | Asset script |
| `scripts/build_full_viva_doc.py` + `doc_content_*.py` | Existing Python scripts that generated the older `.docx` viva documentation | Documentation helper scripts |
| `public/notification-sw.js`, `public/favicon.svg`, `public/icons/*` | Static PWA icons and notification service worker asset | PWA & browser assets |
