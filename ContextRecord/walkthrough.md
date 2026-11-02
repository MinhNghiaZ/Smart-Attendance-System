# Two-Factor Authentication (2FA) Opt-in Toggle for Admin & Lecturer — Implementation Walkthrough

> **Document:** Security Setting: User-Level 2FA Toggle Walkthrough  
> **Directory:** `ContextRecord/walkthrough.md` (Dedicated Record: `ContextRecord/two-factor-auth-toggle.md`)  
> **Previous Walkthrough Archive:** [`ContextRecord/unified-docker-deployment.md`](file:///d:/Smart-Attendance-System/ContextRecord/unified-docker-deployment.md)  
> **Target Audience:** Engineering Team, Security Reviewers, Academic Evaluators / Instructors  
> **Status:** ✅ Completed, Unit-Tested, Built, & Containerized in Docker  
> **Date:** November 02, 2026  

---

## 1. Executive Summary & Objective

### 1.1 Context & Problem Statement
In the initial security baseline of the **Smart Attendance System**, Two-Factor Authentication (2FA) via 6-digit email OTP was **hard-enforced** globally for all accounts bearing privileged roles (`admin` and `lecturer`). While secure, this strict policy imposed operational friction during routine lectures and laboratory management when access was required immediately.

### 1.2 Implemented Solution
This implementation transitions 2FA into a **self-service, per-user security option** configured directly from the user's profile settings:
- **Default State**: Disabled (`isTwoFactorEnabled = false`) to ensure backward compatibility and smooth operational transitions.
- **Opt-in Toggle Switch**: Added to both the **Admin Settings Page** (`/admin/settings`) and the **Lecturer Settings Page** (`/lecturer/settings`).
- **Conditional Login Enforcement**: During credential authentication (`POST /auth/login`), email OTP dispatch and verification are triggered **only** if the authenticated privileged user has actively enabled 2FA.
- **Student Immunity**: Student accounts continue to bypass 2FA under all circumstances to satisfy the core requirement of sub-second classroom face-check-in throughput.
- **Audit & Governance**: Every toggle event is immutably recorded in PostgreSQL `audit_log` (`action_type: 'AUTH_2FA_TOGGLE'`).

---

## 2. Authentication & Toggle Flow Architecture

```mermaid
flowchart TD
    A["User submits credentials (POST /auth/login)"] --> B{"Password Valid?"}
    B -- No --> C["401 Invalid Credentials\n(Enumeration-safe)"]
    B -- Yes --> D{"Global Kill-Switch Active?\n(AUTH_ENABLE_2FA != 'false')"}
    D -- No --> E["completeLogin()\n(Issue JWT Cookies)"]
    D -- Yes --> F{"Role in [admin, lecturer]?"}
    F -- No (Student) --> E
    F -- Yes --> G{"user.isTwoFactorEnabled == true?"}
    G -- No (Default) --> E
    G -- Yes (Opted-in) --> H["Generate 6-digit OTP\nStore session in Redis (180s)\nQueue email via BullMQ"]
    H --> I["Response: requires2FA = true\nPrompt OTP Verification Modal"]

    subgraph "Settings Security Management (/admin/settings & /lecturer/settings)"
    J["User navigates to Settings"] --> K["Fetch Profile (GET /auth/me)\nDisplay current 2FA status"]
    K --> L["User toggles switch"]
    L --> M["PATCH /auth/2fa/toggle { enabled: boolean }\nGuarded by RolesGuard + Throttler"]
    M --> N["Service validates role & updates DB\nEmits AuditLog (AUTH_2FA_TOGGLE)"]
    N --> O["Optimistic Query Cache Update\nInstant UI feedback with Toast notification"]
    end
```

---

## 3. Comprehensive Layer-by-Layer Implementation

### 3.1 Database Layer (PostgreSQL 18 & Prisma 7)
- **Schema Modification** ([`backend/prisma/schema.prisma`](file:///d:/Smart-Attendance-System/backend/prisma/schema.prisma)):
  Added the `isTwoFactorEnabled` scalar boolean to the `User` model:
  ```prisma
  model User {
    ...
    isActive           Boolean   @default(true) @map("is_active")
    isTwoFactorEnabled Boolean   @default(false) @map("is_two_factor_enabled")
    mustChangePassword Boolean   @default(false) @map("must_change_password")
    ...
  }
  ```
- **Migration** ([`backend/prisma/migrations/20261102031309_add_is_two_factor_enabled/migration.sql`](file:///d:/Smart-Attendance-System/backend/prisma/migrations/20261102031309_add_is_two_factor_enabled/migration.sql)):
  ```sql
  -- AlterTable
  ALTER TABLE "user" ADD COLUMN "is_two_factor_enabled" BOOLEAN NOT NULL DEFAULT false;
  ```
- **Prisma Client Regeneration**:
  Executed `npx prisma generate` to synchronize generated typings in `backend/src/generated/prisma`.

### 3.2 Backend Layer (NestJS 11)
- **Data Transfer Objects (DTOs)**:
  - [`Toggle2faDto`](file:///d:/Smart-Attendance-System/backend/src/auth/dto/toggle-2fa.dto.ts) (New): Validates incoming payload using `class-validator` (`@IsBoolean()`) and registers OpenAPI metadata via `@ApiProperty`.
  - [`CurrentUserResponseDto`](file:///d:/Smart-Attendance-System/backend/src/auth/dto/current-user-response.dto.ts): Extended with `readonly isTwoFactorEnabled: boolean` to expose the flag to the client.
- **Service Layer** ([`backend/src/auth/auth.service.ts`](file:///d:/Smart-Attendance-System/backend/src/auth/auth.service.ts)):
  - **`login()`**: Separated the system-wide emergency kill-switch (`AUTH_ENABLE_2FA`) from the personal user setting:
    ```typescript
    const globalKillSwitch = this.configService.get<string>('auth.enable2FA', 'true') === 'true';
    const isPrivilegedRole = user.role.roleName === 'admin' || user.role.roleName === 'lecturer';

    if (globalKillSwitch && isPrivilegedRole && user.isTwoFactorEnabled) {
      // Dispatch 6-digit OTP via Redis & BullMQ
    }
    ```
  - **`getMe()`**: Added `isTwoFactorEnabled: true` to the Prisma explicit `select` projection and mapped it into the response.
  - **`toggle2FA(userId, enabled)`**:
    - Validates user existence and active status.
    - Implements defense-in-depth by re-verifying the role at the service layer (`['admin', 'lecturer']`).
    - Updates `isTwoFactorEnabled` in PostgreSQL.
    - Asynchronously writes an audit event to `AuditLog` (`actionType: 'AUTH_2FA_TOGGLE'`).
- **Controller Layer** ([`backend/src/auth/auth.controller.ts`](file:///d:/Smart-Attendance-System/backend/src/auth/auth.controller.ts)):
  - Added endpoint `PATCH /auth/2fa/toggle`.
  - Guarded with `@Roles('admin', 'lecturer')` and strict rate limiting (`@Throttle({ default: { limit: 5, ttl: 60_000 } })`).

### 3.3 Frontend Layer (Next.js 16 + Tailwind CSS v4 + next-intl)
- **API Types** ([`frontend/src/lib/types/api.ts`](file:///d:/Smart-Attendance-System/frontend/src/lib/types/api.ts)):
  Extended the `User` interface with optional `isTwoFactorEnabled?: boolean`.
- **Custom React Query Mutation** ([`frontend/src/lib/api/hooks/auth.ts`](file:///d:/Smart-Attendance-System/frontend/src/lib/api/hooks/auth.ts)):
  ```typescript
  export function useToggle2FA() {
    const queryClient = useQueryClient();
    return useMutation({
      mutationFn: async (enabled: boolean) => {
        const res = await apiClient.patch<{
          message: string;
          isTwoFactorEnabled: boolean;
        }>('/auth/2fa/toggle', { enabled });
        return res.data;
      },
      onSuccess: (data) => {
        queryClient.setQueryData(['currentUser'], (old: User | undefined) =>
          old ? { ...old, isTwoFactorEnabled: data.isTwoFactorEnabled } : old,
        );
      },
    });
  }
  ```
- **Bilingual Localization** ([`frontend/src/locales/vi/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/vi/common.json) & [`frontend/src/locales/en/common.json`](file:///d:/Smart-Attendance-System/frontend/src/locales/en/common.json)):
  Added structured translation keys under `Admin.SettingsPage` and `Lecturer.SettingsPage` (`twoFactor`, `twoFactorDesc`, `twoFactorOn`, `twoFactorOff`, `twoFactorEnableSuccess`, `twoFactorDisableSuccess`, `twoFactorError`).
- **UI Pages**:
  - **Admin Settings** ([`frontend/src/app/(desktop)/admin/settings/page.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/admin/settings/page.tsx)): Added an interactive card with Emerald accents (`bg-emerald-500`, `text-emerald-600`), animated switch, and loading spinners.
  - **Lecturer Settings** ([`frontend/src/app/(desktop)/lecturer/settings/page.tsx`](file:///d:/Smart-Attendance-System/frontend/src/app/(desktop)/lecturer/settings/page.tsx)): Matched design with Amber accents (`bg-amber-500`, `text-amber-600`).

---

## 4. Verification & Validation Results

### 4.1 Backend Automated Unit Tests
Executed `npm test -- auth` across all authentication suites:
```bash
PASS src/auth/guards/roles.guard.spec.ts (5.838 s)
PASS src/auth/guards/jwt-auth.guard.spec.ts (6.903 s)
PASS src/auth/auth.service.spec.ts (9.17 s)
PASS src/auth/auth.controller.spec.ts (11.579 s)

Test Suites: 4 passed, 4 total
Tests:       48 passed, 48 total
Snapshots:   0 total
Time:        14.445 s
Ran all test suites matching auth.
```

#### Unit Test Scenarios Verified:
- ✅ `toggle2FA()` successfully enables 2FA and returns `{ isTwoFactorEnabled: true }`.
- ✅ `toggle2FA()` successfully disables 2FA and returns `{ isTwoFactorEnabled: false }`.
- ✅ Student account invoking `toggle2FA()` is rejected with `ForbiddenException`.
- ✅ Non-existent or inactive user invoking `toggle2FA()` triggers `UnauthorizedException`.
- ✅ `login()` with `isTwoFactorEnabled: true` halts cookie generation and returns `{ requires2FA: true }`.
- ✅ `login()` with `isTwoFactorEnabled: false` bypasses OTP and completes login directly.
- ✅ `PATCH /auth/2fa/toggle` controller endpoint validates user identity from JWT payload.

### 4.2 Frontend Compilation & Turbopack Build
Executed `npm run build` in `frontend/`:
```bash
▲ Next.js 16.2.4 (Turbopack)
✓ Compiled successfully in 18.3s
  Running TypeScript ...
  Finished TypeScript in 36.4s ...
✓ Generating static pages using 11 workers (28/28) in 1840ms
```
- Strict TypeScript verification passed with 0 errors.
- All 28 dynamic and static pages compiled cleanly.

### 4.3 Full-Stack Docker Deployment & Data Integrity Check
Rebuilt and deployed the stack using `docker compose up -d --build backend frontend`:

```
Container vector-geo-db         Healthy (PostgreSQL 18 + PostGIS + pgvector)
Container attendance-redis      Healthy (Redis 7)
Container attendance-backend    Up (NestJS on port 3001)
Container attendance-frontend   Up (Next.js on port 3000)
Container smart-attendance-ai   Up (FastAPI on port 8000)
```

#### Data Persistence & Migration Log:
Backend container logs confirm seamless schema deployment without overwriting data:
```
⏳ Running database migrations...
Datasource "db": PostgreSQL database "smart_attendance_db", schema "public" at "db:5432"
5 migrations found in prisma/migrations
No pending migrations to apply.

🔍 Checking if database needs seeding...
ℹ️  Database already has 23 users — skipping seed.
🚀 Application running on: http://localhost:3001
```
- Existing user records, student face biometrics, and schedules were preserved without alteration.

---

## 5. Manual Testing Runbook

| Step | Action | Expected Result |
|---|---|---|
| **1. Default Login** | Log in with `admin` / `SeedPass@2025` | Directly redirects to `/admin/dashboard` without OTP prompt. |
| **2. Navigate Settings** | Go to `/admin/settings` | 2FA Card is visible below account details. Badge indicates **"Đang tắt" / "Disabled"**. |
| **3. Toggle ON** | Click the switch to enable 2FA | Switch slides right, shows spinner, toast alerts *"Đã kích hoạt xác thực 2 bước thành công"*, badge turns green (**"Đang bật" / "Enabled"**). |
| **4. 2FA Login Flow** | Log out, then log in again as `admin` | System prompts for 6-digit OTP modal. An email is delivered to the admin's inbox. |
| **5. Complete OTP** | Submit the 6-digit OTP | Validates against Redis session and enters the dashboard. |
| **6. Toggle OFF** | Go to `/admin/settings`, turn the switch off | Toast displays *"Đã tắt xác thực 2 bước"*, badge turns gray. |
| **7. Verify Direct Access** | Log out and log in again | Directly enters dashboard without requesting OTP. |
| **8. Lecturer Verification**| Log in as a lecturer and visit `/lecturer/settings` | Identical workflow renders with Amber theme accents. |
| **9. Student Immunity** | Log in as a student | Directly enters dashboard; no 2FA toggle exists in student settings. |
| **10. Audit Verification** | Inspect PostgreSQL `audit_log` | Entries exist for action `AUTH_2FA_TOGGLE` with timestamp and actor ID. |
