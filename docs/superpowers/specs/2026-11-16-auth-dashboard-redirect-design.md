# Design Document: Authenticated User Auto-Redirect to Role Dashboard

**Date:** 2026-11-16  
**Status:** Approved  
**Topic:** Root Route (`/`) and `/login` Route Auto-Redirection for Authenticated Users  

---

## 1. Intent and The Why

Currently, when any user accesses the root domain `https://sas.eiu.com.vn/` (route `/`), `frontend/src/app/page.tsx` unconditionally redirects them to `/login`. Furthermore:
- Next.js Proxy/Middleware (`frontend/src/proxy.ts`) only matches `/admin/:path*`, `/lecturer/:path*`, and `/student/:path*`, ignoring `/` and `/login`.
- The login page (`frontend/src/app/login/page.tsx`) renders the login form regardless of whether an active, valid authentication session already exists in `HttpOnly` cookies.
- If an already-authenticated user navigates to `/` or directly types `/login`, they are greeted with the login screen instead of being routed to their workspace.

### Goals
- **Instantaneous Server-Side Redirection:** Automatically redirect authenticated users accessing `/` or `/login` directly to their respective role dashboard:
  - `admin` -> `/admin/dashboard`
  - `lecturer` -> `/lecturer/dashboard`
  - `student` -> `/student/dashboard`
- **Zero-Flicker UX:** Execute the redirect at the HTTP level (307/308 Temporary Redirect in Next.js Middleware/Proxy or Server Component) before rendering the login UI.
- **Graceful Unauthenticated Access:** 
  - Unauthenticated visitors hitting `/` are directed to `/login`.
  - Unauthenticated visitors accessing `/login` see the login form without redirect loops.
- **Cross-Role Edge Guard:** If an authenticated student attempts to open `/admin/*` or `/lecturer/*`, redirect them cleanly to `/student/dashboard` rather than dumping them back to `/login`.
- **Silent Refresh Recovery (Client-Side Fallback):** If `access_token` has expired but `refresh_token` is still valid, client-side session resolution in `login/page.tsx` via `useCurrentUser()` automatically redirects them once silent refresh completes.

### Non-Goals
- Changing JWT secret verification at the edge: Cryptographic signature verification is handled by the backend NestJS service; the Next.js proxy inspects unencrypted JWT payload claims (`role`, `exp`) from secure `HttpOnly` cookies.
- Altering the backend authentication contracts or cookie issuance rules.

---

## 2. Approaches Considered

### Approach A: Client-Side Only (`useEffect` in `login/page.tsx` and `page.tsx`)
- Check `useCurrentUser()` or cookies in React components on client mount.
- **Downside:** Causes noticeable UI flickering (login page flashes or loading spinner shows before redirecting). Poor UX.

### Approach B: Proxy/Middleware + Server Component + Client Fallback (Chosen Approach)
- Handle route matching directly in `src/proxy.ts` for `/` and `/login`.
- Check and decode `access_token` cookie for valid `role` (`admin` | `lecturer` | `student`) and timestamp (`exp > now`).
- In `src/app/page.tsx`: Server Component reads `cookies()`, decodes role, and redirects to dashboard (or `/login` if unauthenticated).
- In `src/app/login/page.tsx`: Client-side `useEffect` with `useCurrentUser()` acts as fallback if `access_token` was expired and silently refreshed by Axios.
- **Advantage:** Blazing fast HTTP 307 redirect at the edge/server with zero flicker, plus resilient client-side fallback for session recovery.

---

## 3. Implementation Details

1. **Shared Utility (`frontend/src/lib/utils/auth-redirect.ts`):**
   - `getRoleFromToken(token?: string): 'admin' | 'lecturer' | 'student' | null`
   - `getDashboardPath(role: 'admin' | 'lecturer' | 'student'): string`
   - Uses `jwt-decode` (already installed) and checks expiration (`exp`).

2. **Next.js Proxy (`frontend/src/proxy.ts`):**
   - Update `config.matcher` to include `'/'`, `'/login'`, `'/admin/:path*'`, `'/lecturer/:path*'`, `'/student/:path*'`.
   - Intercept `/` and `/login`: if valid token with role, redirect to `getDashboardPath(role)`.
   - If `/` has no valid role, redirect to `/login`.
   - If `/login` has no valid role, allow request to proceed.
   - For protected routes, redirect cross-role attempts to their assigned dashboard.

3. **Root Page (`frontend/src/app/page.tsx`):**
   - Read cookies in Server Component.
   - Call `getRoleFromToken()` -> redirect to dashboard if logged in, else `/login`.

4. **Login Page (`frontend/src/app/login/page.tsx`):**
   - Add `useEffect` listening to `useCurrentUser()`. If user data is active, redirect to role dashboard.
