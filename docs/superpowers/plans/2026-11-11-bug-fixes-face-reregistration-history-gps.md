# Bug Fixes: Face Re-registration Flow & GPS History Badge

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 3 bugs: (1a) `CheckinResult` icon hiện sai khi re-registration pending, (1b) `FaceReviewQueueModal` trên lecturer không render khi vào trang sau SSE, (3) GPS warning badge không hiện trong student attendance history.

**Architecture:**
- Bug 1a: `CheckinResult.tsx` đã có logic `isPendingFaceReview` đúng nhưng icon chính vẫn fallthrough sang `isFailed` branch — thêm `isPendingFaceReview` check trước `isLocked` trong icon render block.
- Bug 1b: `getPendingFaceReviews` service trả về đúng data. Vấn đề là `FaceReviewItemDto` chỉ có `mssv` không có `studentCode` → `FaceReviewQueueModal` nhận `studentCode=undefined`. Thêm `studentCode` alias vào DTO và fix initial fetch normalization.
- Bug 3: `AttendanceHistoryDto` và `AttendanceRecord` frontend thiếu `note` field. Thêm vào và render amber badge trong `HistoryList`.

**Tech Stack:** NestJS 11, Next.js 16, TypeScript, Prisma 7, Jest

**Spec:** `C:\Users\PC\.gemini\antigravity\brain\c9ecdd99-9714-4156-88f6-636c8280bed6\bug-analysis.md`

## Global Constraints

- Không thay đổi Prisma schema hay DB migrations
- Không thay đổi BullMQ job structure hay queue names  
- Không thay đổi SSE channel names hay event type strings
- Backend DTOs phải match với frontend interface types
- Không break existing tests — chỉ thêm hoặc sửa tests liên quan
- Backend unit tests dùng Jest, `rootDir: src`, không cần DB

## Review Focus

1. Re-registration job với GPS fail → note chứa cả `PENDING_FACE_REVIEW` và `GPS_MISSING` → `isPendingFaceReview=true` phải override icon render
2. Student bấm re-registration nhưng backend ném `INVALID_RE_REGISTRATION` (chưa có existing attendance) → frontend phải không hiện "pending duyệt" state
3. Lecturer vào trang sau khi SSE event đã fire → initial `/pending-face-reviews` phải trả về record với đầy đủ `studentCode`/`mssv`
4. GPS badge trong history chỉ hiện khi `status=present` hoặc `late` (check-in thành công) — không hiện khi `absent`
5. Note chứa nhiều flags (`[AUTO] LATE (+5m) | [PENDING_FACE_REVIEW] | [WARNING] OUT_OF_RANGE`) → badge logic phải dùng `includes()` substring match, không exact match

---

## Task 1: Fix Bug 1a — CheckinResult Icon Hiển Thị Đúng Khi Pending Face Review

**Root cause:** `CheckinResult.tsx` check `isPendingFaceReview` cho title/subtitle đúng nhưng phần render icon chính (dòng 100–162) không có case `isPendingFaceReview` → khi re-registration thành công (`status=present`), icon hiện đúng; nhưng khi re-registration xảy ra khi GPS fail và final status = `present`/`late`, icon vẫn đúng. **Thực tế bug**: kiểm tra xem có trường hợp processor trả `failureReason` lẫn với `note=PENDING_FACE_REVIEW` không — nếu có thì card render `isFailed` branch nhưng title hiện "Có mặt (Tạm tính)" → mâu thuẫn trực quan.

Giải pháp đơn giản nhất: thêm `isPendingFaceReview` override vào icon block để dù `isFailed`/`isLocked` vẫn hiện icon amber clock.

**Files:**
- Modify: `d:\Smart-Attendance-System\frontend\src\app\(mobile)\student\checkin\[session_id]\_components\CheckinResult.tsx`

**Interfaces:**
- Consumes: `result.note?: string`, `result.status: string`
- `isPendingFaceReview = Boolean(result.note?.includes('PENDING_FACE_REVIEW'))` — đã có, không đổi

- [ ] **Step 1: Thêm `isPendingFaceReview` case vào icon block trong `CheckinResult.tsx`**

Trong `CheckinResult.tsx`, tìm block render icon chính (khoảng dòng 100–162). Hiện tại order: `isPresent → isLate → isLocked → isFailed → else`.

Sửa thành order: `isPendingFaceReview → isPresent → isLate → isLocked → isFailed → else`:

```tsx
{isPendingFaceReview ? (
  <motion.div
    initial={{ scale: 0 }}
    animate={{ scale: 1 }}
    transition={{ delay: 0.1, type: 'spring', stiffness: 220, damping: 18 }}
    className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-xl shadow-amber-200"
  >
    <PiClock className="w-12 h-12 text-white" />
  </motion.div>
) : isPresent ? (
  // ... existing isPresent block không đổi
```

Áp dụng tương tự cho `h2` title block nếu chưa check: đảm bảo `isPendingFaceReview` là case đầu tiên trước `isPresent` trong cả title lẫn icon.

- [ ] **Step 2: Verify TypeScript build**

```bash
cd d:\Smart-Attendance-System\frontend && npm run build 2>&1 | Select-String -Pattern "TypeError|error TS" | Select-Object -First 10
```

Expected: build thành công

- [ ] **Step 3: Commit**

```bash
cd d:\Smart-Attendance-System
git add "frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx"
git commit -m "fix(student): isPendingFaceReview icon override in CheckinResult

Show amber clock icon when note contains PENDING_FACE_REVIEW regardless
of underlying status value, ensuring visual consistency with title text."
```

---

## Task 2: Fix Bug 1b — FaceReviewQueueModal Nhận Đủ studentCode

**Root cause:** `getPendingFaceReviews` service (dòng 1211–1222) map sang DTO chỉ có `mssv`, không có `studentCode`. `FaceReviewQueueModal` đọc `currentItem.studentCode || currentItem.mssv` — OK nếu `mssv` có. NHƯNG khi `AttendanceTable` initial fetch normalize (dòng 84–94):

```ts
const code = item.studentCode || item.mssv || '';
```

`item.studentCode` = undefined (vì DTO không có), `item.mssv` = username → `code` = username → đúng.

Vậy `studentCode` hiện thị đúng. **Real bug 1b** là: initial fetch chỉ chạy khi `sessionId` available và trả về data. Nếu lecturer vào trang **trước** khi student submit re-registration → initial fetch = `[]` → `faceReviewQueue=[]`. Sau đó SSE `face-reregister-pending` fire → `setFaceReviewQueue(prev => [...prev, newItem])` → `setIsReviewModalOpen(true)`. **Flow này đúng** nếu lecturer đang connected.

**Actual bug**: `FaceReviewItemDto` backend không có field `hasOriginalFace` và `hasCheckInPhoto` → frontend đặt mặc định `true` (dòng 147–148 trong SSE handler). Nhưng initial fetch (dòng 84–94) **không set** hai field này → `FaceReviewItem` trong queue thiếu `hasOriginalFace` và `hasCheckInPhoto`.

Thêm `hasOriginalFace` và `hasCheckInPhoto` vào DTO backend hoặc normalize đủ trong frontend initial fetch.

**Files:**
- Modify: `d:\Smart-Attendance-System\backend\src\attendance\dto\face-review.dto.ts`
- Modify: `d:\Smart-Attendance-System\frontend\src\app\(desktop)\lecturer\classes\[id]\_components\AttendanceTable.tsx`

**Interfaces:**
- `FaceReviewItemDto` → thêm `hasOriginalFace: boolean`, `hasCheckInPhoto: boolean`
- `getPendingFaceReviews` service → trả về hai fields đó dựa trên data DB

- [ ] **Step 1: Đọc `FaceReviewItemDto` hiện tại**

```bash
Get-Content d:\Smart-Attendance-System\backend\src\attendance\dto\face-review.dto.ts
```

- [ ] **Step 2: Thêm `hasOriginalFace` và `hasCheckInPhoto` vào `FaceReviewItemDto`**

Trong `face-review.dto.ts`, thêm 2 fields:

```ts
hasOriginalFace: boolean;    // true nếu student_profile có face_embedding
hasCheckInPhoto: boolean;    // true nếu có attendanceDetails record với imagePath
```

- [ ] **Step 3: Update `getPendingFaceReviews` service để trả về 2 fields mới**

Trong `attendance.service.ts` hàm `getPendingFaceReviews` (dòng 1211–1222), kiểm tra `attendanceDetails` để xác định `hasCheckInPhoto`. Kiểm tra `studentFaceRows` cho `hasOriginalFace`.

Thêm query check face embedding:
```ts
// Trong include block, thêm:
enrollment: {
  include: {
    student: {
      select: {
        userId: true,
        fullName: true,
        username: true,
      },
    },
    // Dùng $queryRaw ở ngoài loop để check embedding
  },
},
```

Vì `face_embedding` là `Unsupported` type, dùng `$queryRaw` riêng sau `findMany`:

```ts
const studentIds = attendances.map(a => a.enrollment.student.userId);
const studentsWithFace = await this.prisma.$queryRaw<{ studentId: string }[]>`
  SELECT student_id::text AS "studentId"
  FROM student_profile
  WHERE student_id = ANY(${studentIds}::uuid[])
    AND face_embedding IS NOT NULL
`;
const studentsWithFaceSet = new Set(studentsWithFace.map(r => r.studentId));

return attendances.map((att) => ({
  attendanceId: att.attendanceId,
  studentId: att.enrollment.student.userId,
  studentName: att.enrollment.student.fullName,
  mssv: att.enrollment.student.username,
  capturedAt: att.attendanceDetails?.[0]?.capturedAt?.toISOString() ?? att.checkedInAt?.toISOString() ?? new Date().toISOString(),
  status: att.status,
  note: att.note ?? undefined,
  hasOriginalFace: studentsWithFaceSet.has(att.enrollment.student.userId),
  hasCheckInPhoto: (att.attendanceDetails?.length ?? 0) > 0,
}));
```

- [ ] **Step 4: Update normalization trong `AttendanceTable.tsx` initial fetch để pass qua `hasOriginalFace` và `hasCheckInPhoto`**

Trong `AttendanceTable.tsx` dòng 84–94, sửa normalize:

```ts
const normalized = res.data.map((item) => {
  const code = item.studentCode || item.mssv || '';
  const at = item.submittedAt || item.capturedAt || new Date().toISOString();
  return {
    ...item,
    studentCode: code,
    mssv: code,
    submittedAt: at,
    capturedAt: at,
    hasOriginalFace: item.hasOriginalFace ?? true,   // ← dùng giá trị từ API
    hasCheckInPhoto: item.hasCheckInPhoto ?? true,   // ← dùng giá trị từ API
  };
});
```

- [ ] **Step 5: Verify TypeScript build cả backend và frontend**

```bash
cd d:\Smart-Attendance-System\backend && npm run build 2>&1 | Select-String -Pattern "error TS" | Select-Object -First 10
cd d:\Smart-Attendance-System\frontend && npm run build 2>&1 | Select-String -Pattern "TypeError|error TS" | Select-Object -First 10
```

Expected: cả hai build thành công

- [ ] **Step 6: Commit**

```bash
cd d:\Smart-Attendance-System
git add backend/src/attendance/dto/face-review.dto.ts
git add backend/src/attendance/attendance.service.ts
git add "frontend/src/app/(desktop)/lecturer/classes/[id]/_components/AttendanceTable.tsx"
git commit -m "fix(lecturer): add hasOriginalFace/hasCheckInPhoto to FaceReviewItemDto

Backend now queries face embedding existence from student_profile and
attendance_details to populate boolean flags. Frontend initial fetch
uses API values instead of hardcoding true."
```

---

## Task 3: Fix Bug 3 — GPS Warning Badge Trong Student Attendance History

**Root cause đã xác nhận:**
- `AttendanceHistoryDto` (backend type) không có `note` field
- `getStudentAttendanceHistory` không map `a.note`
- `AttendanceRecord` (frontend type) không có `note` field
- `HistoryList.tsx → AttendanceCard` không render GPS badge

**Files:**
- Modify: `d:\Smart-Attendance-System\backend\src\attendance\types\attendance-job.types.ts`
- Modify: `d:\Smart-Attendance-System\backend\src\attendance\attendance.service.ts`
- Modify: `d:\Smart-Attendance-System\frontend\src\app\(mobile)\student\history\_types\index.ts`
- Modify: `d:\Smart-Attendance-System\frontend\src\app\(mobile)\student\history\_components\HistoryList.tsx`
- Test: `d:\Smart-Attendance-System\backend\src\attendance\attendance.service.spec.ts`

**Interfaces:**
- Produces: `AttendanceHistoryDto.note?: string` — optional raw note từ DB
- Produces: `AttendanceRecord.note?: string` — frontend mirror
- Badge render condition: `(status === 'present' || status === 'late') && note?.includes('OUT_OF_RANGE' || 'GPS_MISSING')`

- [ ] **Step 1: Thêm `note?` vào `AttendanceHistoryDto` trong `attendance-job.types.ts`**

```ts
export interface AttendanceHistoryDto {
  id: string;
  subject_name: string;
  subject_code: string;
  date: string;
  time: string;
  status: 'present' | 'late' | 'absent' | 'excused';
  method: 'face_recognition' | 'manual' | 'location';
  confidence?: number;
  semester: string;
  note?: string;  // ← THÊM: raw attendance note, dùng để hiện GPS warning badge
}
```

- [ ] **Step 2: Viết failing test cho `getStudentAttendanceHistory` trả về `note`**

Trong `d:\Smart-Attendance-System\backend\src\attendance\attendance.service.spec.ts`, thêm test:

```ts
describe('getStudentAttendanceHistory', () => {
  it('should include note field when attendance has GPS warning', async () => {
    // Setup mock data với note chứa GPS warning
    // Assert result[0].note === '[AUTO] LATE (+5m) | [WARNING] OUT_OF_RANGE'
  });

  it('should not include note when attendance note is null', async () => {
    // Assert result[0].note === undefined
  });
});
```

- [ ] **Step 3: Run test để verify fail**

```bash
cd d:\Smart-Attendance-System\backend
npm test -- --testPathPattern="attendance.service.spec" --verbose 2>&1 | Select-String -Pattern "PASS|FAIL|✓|✗|note" | Select-Object -First 30
```

Expected: test mới FAIL vì `note` chưa được map

- [ ] **Step 4: Map `note` trong `getStudentAttendanceHistory` trong `attendance.service.ts`**

Trong hàm `getStudentAttendanceHistory` (khoảng dòng 438–465), trong `.map()` callback, thêm field `note`:

```ts
return {
  id: a.attendanceId,
  subject_name: a.session.schedule.section.subject.name,
  subject_code: a.session.schedule.section.subject.code,
  date: `${dayStr}/${monthStr}/${yearStr}`,
  time: `${hoursStr}:${minsStr}`,
  status: (a.status as any) || 'absent',
  method,
  confidence: detail?.confidence,
  semester: a.session.schedule.section.semester.semesterName,
  note: a.note ?? undefined,  // ← THÊM
};
```

- [ ] **Step 5: Run test để verify pass**

```bash
cd d:\Smart-Attendance-System\backend
npm test -- --testPathPattern="attendance.service.spec" --verbose 2>&1 | Select-String -Pattern "PASS|FAIL|✓|✗|note" | Select-Object -First 30
```

Expected: test mới PASS

- [ ] **Step 6: Thêm `note?` vào `AttendanceRecord` frontend type**

Trong `d:\Smart-Attendance-System\frontend\src\app\(mobile)\student\history\_types\index.ts`:

```ts
export interface AttendanceRecord {
  id: string;
  subject_name: string;
  subject_code: string;
  date: string;
  time: string;
  status: 'present' | 'late' | 'absent' | 'excused';
  method: 'face_recognition' | 'manual' | 'location';
  confidence?: number;
  semester: string;
  note?: string;  // ← THÊM
}
```

- [ ] **Step 7: Thêm GPS warning badge trong `HistoryList.tsx → AttendanceCard`**

Trong `HistoryList.tsx`, thêm import `PiNavigationArrow` từ `react-icons/pi`.

Trong component `AttendanceCard`, sau block "View Photo" button (dòng ~165–172) và trước block `{/* Right: Status badge */}`, thêm GPS warning badge:

```tsx
{/* GPS Warning Badge */}
{(record.status === 'present' || record.status === 'late') &&
  record.note &&
  (record.note.includes('OUT_OF_RANGE') || record.note.includes('GPS_MISSING')) && (
  <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-amber-50 dark:bg-amber-500/10 px-2 py-1 border border-amber-200 dark:border-amber-500/30">
    <PiNavigationArrow className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
      GPS không trong phạm vi
    </span>
  </div>
)}
```

Badge đặt trong `<div className="flex-1 min-w-0">` cùng với subject info, bên dưới method row.

- [ ] **Step 8: Verify TypeScript build frontend**

```bash
cd d:\Smart-Attendance-System\frontend
npm run build 2>&1 | Select-String -Pattern "TypeError|error TS" | Select-Object -First 10
```

Expected: build thành công, không có type error

- [ ] **Step 9: Run all backend tests**

```bash
cd d:\Smart-Attendance-System\backend
npm test 2>&1 | Select-String -Pattern "Tests:|Test Suites:|PASS|FAIL" | Select-Object -First 20
```

Expected: tất cả test suites pass

- [ ] **Step 10: Commit**

```bash
cd d:\Smart-Attendance-System
git add backend/src/attendance/types/attendance-job.types.ts
git add backend/src/attendance/attendance.service.ts
git add backend/src/attendance/attendance.service.spec.ts
git add "frontend/src/app/(mobile)/student/history/_types/index.ts"
git add "frontend/src/app/(mobile)/student/history/_components/HistoryList.tsx"
git commit -m "fix(history): show GPS warning badge in student attendance history

- Add optional note field to AttendanceHistoryDto and backend mapping
- Add optional note field to AttendanceRecord frontend type
- Render amber GPS badge in HistoryList when note contains OUT_OF_RANGE or GPS_MISSING
  and status is present/late (successful check-in with location warning)"
```
