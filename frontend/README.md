> 🌐 Language: **English** | [Tiếng Việt](../docs/vi/services/frontend.md)

# Frontend Service (`attendance-frontend`)

Next.js 16 (App Router, `output: 'standalone'`, Turbopack) web application serving three role-specific interfaces: desktop portals for **Admin** and **Lecturer**, and a mobile-first PWA interface for **Student** check-in.

## Tech Stack

- **Framework:** Next.js 16, React 19, TypeScript
- **Styling:** Tailwind CSS v4 (dark/light theme support)
- **i18n:** `next-intl` (`./src/i18n/request.ts`, locale persisted in `NEXT_LOCALE` cookie, `vi` / `en`)
- **State & Data:** Zustand (UI state), TanStack Query (server state), Axios (`src/lib/api-client.ts` with `withCredentials` & silent `/auth/refresh` queue)
- **Edge Vision & Guards:** MediaPipe BlazeFace (real-time face presence & 1:1 square crop before upload) + `VirtualCameraGuard` (blocks OBS/ManyCam/DroidCam/etc.)
- **Reporting:** Client-side `.xlsx` report generation via **ExcelJS** (zero backend memory spikes)
- **Testing:** Vitest + React Testing Library + Playwright (Chrome)

## Route Groups & Directory Conventions

```text
frontend/
├── e2e/
│   ├── checkin-result.visual.spec.ts  # CI visual fixture (no DB/AI needed)
│   ├── checkin-camera.visual.spec.ts  # CI camera state fixture (no real camera needed)
│   ├── full-roles-ui.spec.ts          # Full 23-screen E2E across 3 roles (needs live backend)
│   └── capture-simulation-ui.spec.ts  # Screenshot helper for 600-student simulation
├── next.config.ts                     # standalone output, /api/* rewrite, security headers
└── src/
    ├── proxy.ts                       # Next.js 16 auth & role-prefix guard (exports proxy as middleware)
    ├── i18n/                          # next-intl request config & message loaders
    ├── lib/                           # api-client.ts, errors.ts, validators.ts, API hooks
    └── app/
        ├── login/, forgot-password/, unauthorized/, page.tsx
        ├── (desktop)/admin/           # dashboard, users, subjects, rooms, network, classes, classes/[id], setup-class, logs, settings
        ├── (desktop)/lecturer/        # dashboard, classes, classes/[id], timetable, students, disputes, settings
        └── (mobile)/student/          # dashboard, face-register, checkin/[session_id], history, disputes, settings
```

Each route follows the underscore-prefix convention so Next.js ignores helper folders in routing:
- `_components/` — route-local UI components
- `_hooks/` — state machines and side-effect hooks
- `_types/` — local TypeScript interfaces
- `_utils/` — pure helpers, guards, and formatters

## Key Behaviors & Security Notes

- **API Proxy Rewrite (`next.config.ts`):** Browser calls `/api/*`, which Next.js rewrites server-side to `${BACKEND_URL}/:path*` (default `http://localhost:3001` locally, `http://backend:3001` inside Docker). Keeps auth cookies single-origin.
- **Auth Guard (`src/proxy.ts`):** Protects `/admin/:path*`, `/lecturer/:path*`, and `/student/:path*`. Redirects unauthenticated visitors to `/login?redirect=...` and redirects authenticated users to their role's dashboard if they hit another role's prefix. Server-side NestJS guards remain the authoritative RBAC check.
- **Security Headers (`next.config.ts`):** Sets `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.
- **Untrusted Client Principle:** GPS coordinates and radius checks happen exclusively on the server. If GPS times out or permission is denied, the frontend **does not** fabricate coordinates or block check-in; it submits the capture and displays the server's adaptive decision (`3/3`, `2/3`, `1/3`).
- **Camera & HTTPS:** Mobile browsers require **HTTPS** (or `localhost`) for `getUserMedia` and `navigator.geolocation`. Errors are classified inline with bilingual VI/EN guidance.
- **Phase-2 Improvement Note:** MediaPipe BlazeFace WASM/model files currently load from CDN and should be self-hosted under `frontend/public/` in Phase 2 (see [`docs/ROADMAP.md`](../docs/ROADMAP.md)).

## Environment Variables (`frontend/.env.local`)

Copy from [`frontend/.env.example`](.env.example):

| Variable | Default | Purpose |
| --- | --- | --- |
| `BACKEND_URL` | `http://localhost:3001` | Server-side rewrite target (`http://backend:3001` in Docker) |
| `NEXT_PUBLIC_API_URL` | `/api` | Client Axios base URL |
| `NEXT_PUBLIC_REALTIME_MODE` | `real` | Realtime transport mode (`real` or `mock`) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | *(empty)* | Optional Google OAuth client ID (baked in at Docker build time via `ARG`) |

## Commands (run inside `frontend/`)

```sh
npm ci                                 # Install dependencies
npm run dev                            # Start dev server with Turbopack (0.0.0.0:3000)
npm run build                          # Production standalone build + TypeScript check
npm run lint                           # Run ESLint
npm test                               # Run Vitest unit & hook tests
npx playwright install chrome          # Install Chrome once for Playwright
# CI camera & result visual regressions (no DB/AI needed; run after `npm run build`)
npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts
# Full 3-role E2E (requires live backend + seeded DB)
npx playwright test e2e/full-roles-ui.spec.ts
```

> Always run `npm run build` before Playwright fixture specs that create temporary routes so stale route caches do not break typing.
