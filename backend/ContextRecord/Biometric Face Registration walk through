# Task 9 — Biometric Face Registration: Walkthrough

## What Was Built

`POST /biometrics/register` — full biometric enrollment pipeline for students.

---

## New Files

| File | Purpose |
|------|---------|
| [orthogonal-transform.service.ts](file:///d:/Smart-Attendance-System/backend/src/common/crypto/orthogonal-transform.service.ts) | Secret 512×512 orthogonal matrix generator (HMAC-SHA256 DRBG + Gram-Schmidt) with `matrix_v1.bin` persistence |
| [orthogonal-transform.service.spec.ts](file:///d:/Smart-Attendance-System/backend/src/common/crypto/orthogonal-transform.service.spec.ts) | 7 unit tests: MᵀM=I orthogonality, cosine distance preservation, persistence, isolation, error handling |
| [biometric-storage.service.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/services/biometric-storage.service.ts) | AES-256-GCM file encryption, atomic writes (tmp→rename+fsync), decryption, deletion |
| [biometric-storage.service.spec.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/services/biometric-storage.service.spec.ts) | 8 unit tests: file layout, round-trip, IV uniqueness, atomic write, GCM tampering, deletion |
| [biometrics.service.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/biometrics.service.ts) | Pipeline orchestrator: validation → AI → encryption → DB → audit |
| [biometrics.controller.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/biometrics.controller.ts) | HTTP layer: `POST /register`, `GET /image/:id`, `DELETE /:id` |
| [biometrics.module.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/biometrics.module.ts) | NestJS module wiring |
| [biometric-register-response.dto.ts](file:///d:/Smart-Attendance-System/backend/src/biometrics/dto/biometric-register-response.dto.ts) | 200 OK response shape |

---

## Modified Files

| File | Change |
|------|--------|
| [configuration.ts](file:///d:/Smart-Attendance-System/backend/src/config/configuration.ts) | Added `biometrics.{ encryptionKey, transformSecret, storagePath }` |
| [env.validation.ts](file:///d:/Smart-Attendance-System/backend/src/config/env.validation.ts) | Startup validation for `BIOMETRIC_ENCRYPTION_KEY` (64-hex), `EMBEDDING_TRANSFORM_SECRET` (≥32 chars), `BIOMETRIC_STORAGE_PATH` (optional) |
| [.env](file:///d:/Smart-Attendance-System/backend/.env) | Added dev values for all 3 biometric vars |
| [.env.example](file:///d:/Smart-Attendance-System/backend/.env.example) | Documented all 3 vars with generation commands |
| [schema.prisma](file:///d:/Smart-Attendance-System/backend/prisma/schema.prisma) | Added `encryptedImagePath`, `imageMimeType`, `imageSizeBytes`, `matrixVersion`, `registeredAt`, `updatedAt` to `StudentProfile` |
| [face-recognition.service.ts](file:///d:/Smart-Attendance-System/backend/src/face-recognition/face-recognition.service.ts) | Injected `OrthogonalTransformService`; both `registerStudentFace` and `verifyStudentFace` now transform embeddings internally |
| [face-recognition.module.ts](file:///d:/Smart-Attendance-System/backend/src/face-recognition/face-recognition.module.ts) | Provides + exports `OrthogonalTransformService` |
| [app.module.ts](file:///d:/Smart-Attendance-System/backend/src/app.module.ts) | Registered `BiometricsModule` |

---

## Migration Applied

```
20260810025552_add_biometric_registration_fields
```

Columns added to `student_profile`:
- `encrypted_image_path VARCHAR(500)`
- `image_mime_type VARCHAR(50)`
- `image_size_bytes INTEGER`
- `matrix_version INTEGER DEFAULT 1`
- `registered_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`

---

## Test Results

```
✅ OrthogonalTransformService  7/7 passed
✅ BiometricStorageService      8/8 passed
✅ TSC type check               0 new errors (pre-existing spec errors unchanged)
```

---

## Registration Flow

```
POST /biometrics/register (multipart, field: file)
  │
  ├─ [1] MIME + magic byte validation (image/jpeg, image/png, image/webp)
  ├─ [2] File size guard (≤ 5 MB at Multer + service level)
  ├─ [3] Student profile existence check (NotFoundException if missing)
  ├─ [4] FastAPI AI → liveness score + 512-dim ArcFace embedding
  │       (BadRequest on no/multi face, Forbidden on liveness fail)
  ├─ [5] AES-256-GCM encrypt image → atomic write to storage/biometrics/
  │       (plaintext buffer zeroed after this step)
  ├─ [6] FaceRecognitionService.registerStudentFace(studentId, rawEmbedding, metadata)
  │       → OrthogonalTransformService.transform(rawEmbedding)  [M × e_raw]
  │       → $executeRaw UPDATE student_profile (embedding + 5 metadata cols)
  │       (DB error → delete new encrypted file → rollback)
  ├─ [7] AuditLog.create (BIOMETRIC_REGISTER)   ← sequential, not in same transaction as [6]
  └─ [8] Delete old encrypted file (best-effort, after commit)
```

> [!NOTE]
> `imageSizeBytes` is captured before `fileBuffer.fill(0)` — the value is already stored in the local `fileBuffer.length` which is a primitive number, so zeroization does not affect it.

> [!WARNING]
> **Non-atomic audit log**: Steps [6] and [7] are two separate sequential database operations. The `$executeRaw UPDATE student_profile` in `registerStudentFace` runs in its own auto-committed statement, and `prisma.auditLog.create` is a subsequent independent write. No `prisma.$transaction()` wrapper is present. The approved implementation plan required both to run inside a single Prisma transaction. This is a **known implementation gap** to be addressed in a follow-up task.

---

## Security Properties

- **No plaintext to disk**: Multer `memoryStorage()` keeps the upload in RAM only.
- **Buffer zeroization**: `fileBuffer.fill(0)` immediately after `encryptAndSave()`.
- **AES-256-GCM with auth tag**: File tampering is detected on decryption.
- **Atomic writes**: `tmp → fsync → rename` prevents partial file reads.
- **Orthogonal transform (defense in depth)**: Transformed embeddings stored in the database are not directly usable without `matrix_v1.bin`. The transform is mathematically reversible (M⁻¹ = Mᵀ), so this is **not** equivalent to cryptographic hashing. The security guarantee is defense in depth against a DB-only leak: an attacker who obtains only the database rows but not `matrix_v1.bin` cannot trivially use a stolen embedding to impersonate a student at a system boundary that verifies against raw embeddings.
- **DB rollback**: If the DB update fails, the new encrypted file is deleted from disk before re-throwing.
- **RBAC on registration**: Student can only register themselves. Admin can register on behalf of any student via `?studentId=` query parameter. Lecturers and other-student access are denied.

---

## Endpoint Access Control

### `GET /biometrics/image/:studentId`

- **Student (self)**: Allowed. `actorId === studentId` check passes.
- **Student (other)**: Denied. `ForbiddenException('Access denied')`.
- **Admin**: Unrestricted.
- **Lecturer**: Allowed **only** if the target student is enrolled in at least one section taught by the requesting lecturer. Enforced via `prisma.enrollment.findFirst({ where: { studentId, section: { lecturerId: actorId } } })`.
- **Response**: Decrypted buffer streamed with `Content-Type: <stored mimeType>` (defaults to `image/jpeg` if null), `Cache-Control: no-store, private`.

### `DELETE /biometrics/:studentId` — Returns `204 No Content`

- **Student (self)**: Allowed.
- **Admin**: Unrestricted.
- **Lecturer / other student**: Denied.
- **Behavior**:
  1. `$executeRaw` sets `face_embedding = NULL`, `encrypted_image_path = NULL`, `image_mime_type = NULL`, `image_size_bytes = NULL`, `updated_at = NOW()`.
  2. `auditLog.create({ actionType: 'BIOMETRIC_DELETE' })` — written sequentially (not in same transaction as the UPDATE).
  3. `storage.deleteFile(encryptedPath)` — best-effort after DB commit (`void`, non-blocking).

---

## Known Implementation Gaps (vs. Approved Plan)

| # | Gap | Impact |
|---|-----|--------|
| G1 | `UPDATE student_profile` + `auditLog.create` are not wrapped in `prisma.$transaction()` | Audit log could be written even if the UPDATE was somehow partially applied, or lost if the process crashes between the two operations |
| G2 | No minimum resolution check (256×256 pixels) — approved plan required it | Clients can submit arbitrarily small images; face quality is not guaranteed before the AI service call |
| G3 | No endpoint-specific `@Throttle` on `POST /biometrics/register` — plan required 5 attempts/hour | Only the global throttler applies; no tighter per-endpoint abuse prevention |
