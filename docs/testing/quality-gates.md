> 🌐 Language: **English** | [Tiếng Việt](../vi/quality-gates.md)

# Quality Gates & Enforced Business Rules

This document specifies non-negotiable business invariants, verification thresholds, and CI gates protecting **Smart Attendance System v1.0**.

---

## 1. Enforced UX & Validation Rules

| Scenario | Required Behavior | Guarding Tests |
| --- | --- | --- |
| Login form | Accepts username/email (`3–100` chars) and password (`>= 6` chars) on form validation. Backend transport limits apply separately (`identifier <= 255`, `password <= 128`). | `frontend/src/lib/__tests__/validators.test.ts` |
| GPS timeout / permission denied | Wait for GPS lookup; if unavailable, **do not fabricate coordinates** and **do not mark absent client-side**. Submit capture so the backend evaluates IP/face + soft GPS warning. | `frontend/src/lib/__tests__/checkin-gps.test.ts`, backend processor specs |
| Cancelled capture / unmount | Do not send a request still awaiting GPS resolution. | `checkin-gps.test.ts` |
| Retry attempt | Acquire fresh GPS coordinates on retry. | `checkin-gps.test.ts` |
| Camera errors | Classify permission / hardware / busy / unknown with VI/EN guidance. | `camera-guards.test.ts` |
| Capture/submit error | Show inline, pause auto-capture, avoid global toast spam. | `checkin-camera-error.test.tsx`, `checkin-inline-errors.test.ts` |
| Verification steps (`3/3`, `2/3`, `1/3`) | Render server-returned summary only; never infer `present`/`absent` from step counts on the client. | Attendance processor/relay/SSE/polling & Playwright tests |

Never lower recognition thresholds or alter attendance semantics merely to turn a failing test green.

## 2. Mask Detection Thresholds (2026-11-18)

- **Registration (`BiometricsService`):** Reject if `maskScore >= MASK_THRESHOLD_REGISTER` (default `0.95`).
- **Auto-registration / re-registration (`AttendanceProcessor`):** Reject if `maskScore >= 0.95`.
- **Routine check-in:** When identity mismatches and `maskScore >= MASK_THRESHOLD_CHECKIN` (default `0.95`), return `MASK_DETECTED`. If identity matches and liveness passes, do not reject solely for mask score.
- **AI Service:** When liveness fails and `mask_score >= 0.95`, prioritize `MASK_DETECTED` over `SPOOF_DETECTED`.
- `MASK_DETECTION_ENABLED` defaults to `true`; when `false`, AI returns `mask_score = 0.0`.
- **Sunglasses check removed** from AI, backend, and frontend (`2026-11-18`).

## 3. Automatic Absence Finalization (`AttendanceFinalizationJob`)

- Runs **every minute** (`Asia/Ho_Chi_Minh`) using a heartbeat-backed Redis distributed lock.
- Deadline = session start time (UTC+7) + `maxLateMinutes` (session override → section override → default `30` min). The final minute stays open (e.g., deadline `08:00` expires at `08:01`).
- Creates `absent` rows for unsubmitted students and moves eligible `pending` rows to `absent`, attaching note `CHECKIN_EXPIRED`.
- **Preserves** `present`, `late`, `excused`, `absent`, `MANUAL` overrides, and pending face-review attempts. Fresh submissions wait at least `2` minutes for AI resolution. Students enrolled after the deadline are not auto-marked absent.
- Executes per session inside a **Serializable** transaction; conflicts/errors log and retry next tick; skips `cancelled` sessions.

## 4. Manual Overrides & Preserving Historical Tags

- `overrideSingleAttendance` and `batchOverrideAttendance` **never overwrite `attendance.note`** — historical failure codes stay visible in `note` and `verification_summary`, while the manual reason is saved in `audit_logs.payload_details` (`ATTENDANCE_OVERRIDE` / `ATTENDANCE_BATCH_OVERRIDE`).
- Realtime SSE emits the chosen status and preserved `note` without emitting `face-reregister-pending` for `MANUAL` records.
- `MANUAL` records are excluded from `getPendingFaceReviews`, rejected by approve/reject endpoints, and filtered out of the UI review queue (`filterActiveFaceReviewQueue`).

## 5. GitHub Actions CI Gates (`.github/workflows/ci.yml`)

Runs on push to `main`, pull requests, and `workflow_dispatch`:
1. **Backend:** `npm ci`, `node node_modules/jest/bin/jest.js --runInBand`, `npm run build`.
2. **Frontend:** `npm ci`, `npm test`, `npm run build` (includes TypeScript check).
3. **Check-in browser regression:** Installs Chrome and runs `e2e/checkin-result.visual.spec.ts` and `e2e/checkin-camera.visual.spec.ts` (7-day artifact retention; no committed images).
4. **AI service:** Python 3.13 + pinned `requirements-test.txt` + `python -m unittest discover -s tests -v` (InsightFace mocked; 3 local-photo tests skip without `ai-service/data/`).

**What CI does NOT cover yet:** live PostgreSQL/Redis E2E tests (`backend/test`), `full-roles-ui.spec.ts`, full-repo lint, load testing, or real-dataset AI accuracy evaluation. Enable GitHub branch protection requiring all 4 jobs on `main`.
