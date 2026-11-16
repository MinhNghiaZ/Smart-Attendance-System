# Auto-Open Location Guide & Streamlined GPS UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically display the platform-appropriate location permission guide modal (iOS/Android) when GPS permission is denied (`code === 1`), display all guide steps pre-expanded in a locked scrollable view, and remove the redundant manual GPS permission card from the student dashboard.

**Architecture:** 
1. Create a client-side device detection utility (`detectPlatform`) distinguishing iOS (iPhone/iPad/iPod, MacIntel touch) from Android.
2. Update `LocationGuideModal` to auto-detect platform (or accept `initialPlatform`), and transform its step list from an interactive accordion into a permanently expanded, smooth-scrolling sequence with non-collapsible headers.
3. Update the student check-in flow (`useCheckin` & `CheckinPage`) to detect `outcome.code === 1` (`GPS_PERMISSION_DENIED`) on initial page load GPS acquisition and immediately trigger the guide modal without requiring manual clicks.
4. Remove the redundant `LocationPermissionCard` from the student dashboard while retaining the standalone `LocationGuide` trigger button.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Framer Motion, next-intl, Vitest.

**Spec:** User request discussion on 2026-11-16:
- Auto-open modal on both platforms, defaulting to the student's current OS (iOS vs Android).
- Guide modal steps must be pre-expanded and locked open (scrollable list without accordion collapse).
- Delete the unnecessary "Kiểm tra vị trí" card (`LocationPermissionCard`) from dashboard.

---

## Global Constraints

- Never mutate state directly; follow React 19 and Next.js 16 immutability guidelines.
- Internationalization: maintain compatibility with `next-intl` (`vi`/`en`).
- Security: GPS coordinates remain validated server-side only; client never assumes permission or mocks valid coordinates.
- Browser compatibility: SSR-safe checks for `window` and `navigator`.

---

## Review Focus

1. **SSR Safety**: `navigator.userAgent` and `navigator.platform` must not crash during server-side rendering or hydration.
2. **Accordion Lock**: Steps in `LocationGuideModal` must remain completely visible, clean, and not close on click or tap.
3. **Modal Re-triggering UX**: Closing the modal allows the user to still use the interface; retrying (`handleRetry`) re-evaluates GPS and re-opens if permission is still denied.
4. **Platform Switching**: Even though platform is auto-detected on modal open, the user can still manually toggle between Android and iPhone tabs.
5. **Dashboard Layout**: Removing `LocationPermissionCard` must leave spacing and UI layout balanced without breaking references in `TimeStatusCard`.

---

### Task 1: Device Platform Detection Utility & Unit Tests

**Files:**
- Create: `frontend/src/lib/utils/devicePlatform.ts`
- Test: `frontend/src/lib/utils/__tests__/devicePlatform.test.ts`

**Interfaces:**
- Produces: `detectPlatform(userAgent?: string, platform?: string, maxTouchPoints?: number): 'ios' | 'android'`

- [ ] **Step 1: Write the failing unit tests for device detection**

```typescript
// frontend/src/lib/utils/__tests__/devicePlatform.test.ts
import { describe, it, expect } from 'vitest';
import { detectPlatform } from '../devicePlatform';

describe('detectPlatform', () => {
  it('detects iPhone from userAgent', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(detectPlatform(ua)).toBe('ios');
  });

  it('detects iPad from userAgent', () => {
    const ua = 'Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(detectPlatform(ua)).toBe('ios');
  });

  it('detects iPad in desktop Safari mode (MacIntel + maxTouchPoints > 1)', () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Safari/605.1.15';
    expect(detectPlatform(ua, 'MacIntel', 5)).toBe('ios');
  });

  it('detects Android from userAgent', () => {
    const ua = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    expect(detectPlatform(ua)).toBe('android');
  });

  it('defaults to android for other/desktop platforms', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    expect(detectPlatform(ua)).toBe('android');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx --prefix frontend vitest run src/lib/utils/__tests__/devicePlatform.test.ts`
Expected: FAIL with module not found or function undefined.

- [ ] **Step 3: Implement `detectPlatform` in `frontend/src/lib/utils/devicePlatform.ts`**

```typescript
export type MobilePlatform = 'ios' | 'android';

export function detectPlatform(
  customUserAgent?: string,
  customPlatform?: string,
  customMaxTouchPoints?: number,
): MobilePlatform {
  if (typeof window === 'undefined' && !customUserAgent) {
    return 'android';
  }

  const ua = customUserAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const plat = customPlatform ?? (typeof navigator !== 'undefined' ? navigator.platform : '');
  const touchPoints = customMaxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (plat === 'MacIntel' && touchPoints > 1);

  if (isIOS) return 'ios';
  return 'android';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx --prefix frontend vitest run src/lib/utils/__tests__/devicePlatform.test.ts`
Expected: PASS

- [ ] **Step 5: Commit Task 1**

```bash
git add frontend/src/lib/utils/devicePlatform.ts frontend/src/lib/utils/__tests__/devicePlatform.test.ts
git commit -m "feat(student): add device platform detection helper"
```

---

### Task 2: Refactor `LocationGuideModal` with Auto-Detection & Locked-Open Steps

**Files:**
- Modify: `frontend/src/components/LocationGuideModal.tsx`

**Interfaces:**
- Props:
  ```typescript
  interface LocationGuideModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialPlatform?: 'android' | 'ios';
  }
  ```

- [ ] **Step 1: Update `LocationGuideModal.tsx` to support auto-detection and permanently expanded steps**

1. Import `detectPlatform` from `@/lib/utils/devicePlatform`.
2. Accept `initialPlatform?: 'android' | 'ios'` in `LocationGuideModalProps`.
3. In `useEffect` when `isOpen` becomes true, initialize `activePlatform` to `initialPlatform ?? detectPlatform()`.
4. Remove `expandedStep`, `toggleStep`, and chevron icons (`PiCaretDown`, `PiCaretUp`).
5. Render all steps directly in a vertical list where each step's header (number badge + title) and body (description + screenshot) are always visible.
6. Make step headers non-interactive / plain static containers (no hover collapse effect or button click) to prevent accidental closing.

- [ ] **Step 2: Verify component builds and renders properly**

Run: `npm --prefix frontend run lint`
Expected: No errors in `LocationGuideModal.tsx`.

- [ ] **Step 3: Commit Task 2**

```bash
git add frontend/src/components/LocationGuideModal.tsx
git commit -m "feat(ui): auto-detect platform and lock open all steps in LocationGuideModal"
```

---

### Task 3: Automatic GPS Guide Popup on Permission Denied in Check-in Page

**Files:**
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts`
- Modify: `frontend/src/app/(mobile)/student/checkin/[session_id]/page.tsx`

**Interfaces:**
- Hook output:
  - `isGpsPermissionDenied: boolean`
  - `startSilentGps: () => Promise<GpsOutcome>`
- Page behavior:
  - When `isGpsPermissionDenied` becomes `true` or `startSilentGps()` settles with `code === 1`, set `showGpsGuide(true)`.
  - Pass `initialPlatform={detectPlatform()}` to `LocationGuideModal`.

- [ ] **Step 1: Update `useCheckin` hook to expose `isGpsPermissionDenied`**

1. In `useCheckin`:
   - Add state: `const [isGpsPermissionDenied, setIsGpsPermissionDenied] = useState(false);`
   - In `startSilentGps`, chain resolution to inspect outcome: if `outcome && 'code' in outcome && outcome.code === 1`, call `setIsGpsPermissionDenied(true)`.
   - In `handleFaceCapture`, if `outcome && 'code' in outcome && outcome.code === 1`, ensure `setIsGpsPermissionDenied(true)`.
   - In `handleRetry`, reset `setIsGpsPermissionDenied(false)` before calling `startSilentGps()`.
   - Export `isGpsPermissionDenied` in the return object of `useCheckin`.

- [ ] **Step 2: Update `CheckinPage` in `page.tsx`**

1. Destructure `isGpsPermissionDenied` from `useCheckin()`.
2. Add an effect:
   ```typescript
   useEffect(() => {
     if (isGpsPermissionDenied) {
       setShowGpsGuide(true);
     }
   }, [isGpsPermissionDenied]);
   ```
3. When `startSilentGps()` is called on mount:
   ```typescript
   useEffect(() => {
     startSilentGps().then((outcome) => {
       if (outcome && 'code' in outcome && outcome.code === 1) {
         setShowGpsGuide(true);
       }
     });
   }, [startSilentGps]);
   ```
4. Render `<LocationGuideModal isOpen={showGpsGuide} onClose={() => setShowGpsGuide(false)} />`.

- [ ] **Step 3: Verify check-in flow via tests or mock run**

Run: `npx --prefix frontend vitest run src/lib/__tests__/gps.test.ts`
Expected: PASS

- [ ] **Step 4: Commit Task 3**

```bash
git add frontend/src/app/\(mobile\)/student/checkin/\[session_id\]/_hooks/index.ts frontend/src/app/\(mobile\)/student/checkin/\[session_id\]/page.tsx
git commit -m "feat(checkin): auto-display location guide modal when GPS permission is denied"
```

---

### Task 4: Remove Redundant Location Check Card from Student Dashboard

**Files:**
- Modify: `frontend/src/app/(mobile)/student/dashboard/page.tsx`
- Modify: `frontend/src/app/(mobile)/student/dashboard/_components/TimeStatusCard.tsx`
- Remove: `frontend/src/app/(mobile)/student/dashboard/_components/LocationPermissionCard.tsx`

- [ ] **Step 1: Remove `LocationPermissionCard` from `StudentDashboardPage`**

1. In `frontend/src/app/(mobile)/student/dashboard/page.tsx`:
   - Remove `import LocationPermissionCard from './_components/LocationPermissionCard';`
   - Remove `<LocationPermissionCard />` from JSX.
   - Retain `<LocationGuide />` below `<AtRiskCourses />`.

- [ ] **Step 2: Clean up unused types and props in `TimeStatusCard.tsx`**

1. In `TimeStatusCard.tsx`:
   - Remove `import type { PermissionStatusType } from './LocationPermissionCard';`
   - Remove `locationPermission` and `onRequireLocationPermission` from `TimeStatusCardProps` and function signature.
2. Remove the file `frontend/src/app/(mobile)/student/dashboard/_components/LocationPermissionCard.tsx`.

- [ ] **Step 3: Run lint to ensure no dangling references**

Run: `npm --prefix frontend run lint`
Expected: 0 errors related to `LocationPermissionCard`.

- [ ] **Step 4: Commit Task 4**

```bash
git add frontend/src/app/\(mobile\)/student/dashboard/page.tsx frontend/src/app/\(mobile\)/student/dashboard/_components/TimeStatusCard.tsx
git rm frontend/src/app/\(mobile\)/student/dashboard/_components/LocationPermissionCard.tsx
git commit -m "refactor(student): remove obsolete location permission card from dashboard"
```

---

### Task 5: End-to-End Build and Verification

**Files:**
- Verified: All changed frontend components and utilities

- [ ] **Step 1: Run frontend unit tests**

Run: `npx --prefix frontend vitest run src/lib/utils/__tests__/devicePlatform.test.ts src/lib/__tests__/gps.test.ts`
Expected: All tests pass.

- [ ] **Step 2: Run frontend ESLint check**

Run: `npm --prefix frontend run lint`
Expected: Clean linting check without syntax or type errors.

- [ ] **Step 3: Run Next.js build**

Run: `npm --prefix frontend run build`
Expected: Successful Turbopack / Next.js production build.
