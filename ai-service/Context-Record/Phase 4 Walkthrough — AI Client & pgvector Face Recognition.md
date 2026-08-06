# Phase 4 Walkthrough — AI Service Client Module & pgvector Face Recognition Service

**Project:** Smart Attendance System
**Module:** AI Integration Layer — Biometric Verification Pipeline
**Implementation Period:** Phase 4 of Backend Development
**Stack:** NestJS · Prisma 7 · PostgreSQL 18 · pgvector 0.8.3 · FastAPI · Redis (ioredis) · BullMQ · InsightFace · MiniFASNetV2
**Report Date:** 2026-08-06
**Revision Date:** 2026-08-06 (Fact-check pass 1: findings F1–F4 applied; Consistency pass 2: findings C1–C2 applied)

---

## 1. Executive Summary

The Smart Attendance System requires three-layer verification before a student attendance check-in is accepted: network-based IP validation, GPS geofencing, and biometric face recognition. This report documents the implementation of the **AI integration layer** — the two internal modules that together complete the biometric verification step.

**Problem addressed:** The NestJS backend had no mechanism to communicate with the FastAPI AI inference service, and no implementation existed to perform face-embedding comparison in PostgreSQL using the `pgvector` extension.

**Outcome:** Two NestJS modules were delivered:

1. **`AiClientModule`** (`src/ai-client/`) — a typed, single-attempt HTTP client that calls the FastAPI service's canonical `POST /api/faces/verify` endpoint, handles all response and error cases, and returns a strongly-typed 512-dimensional ArcFace embedding to the caller.

2. **`FaceRecognitionModule`** (`src/face-recognition/`) — a native SQL service that compares an incoming face embedding against the student's stored vector using pgvector's Cosine distance operator (`<=>`), resolves the similarity threshold from the database configuration (`face_recognition.min_confidence = 0.85`) with Redis caching, and returns a typed verdict.

A companion FastAPI endpoint (`POST /api/faces/verify`) was added to the AI service, designed as a stateless extraction endpoint with strict HTTP 4xx/5xx status code semantics required by the single-retry-layer architecture.

The implementation passes a full TypeScript build with zero errors and **24/24 unit tests** across both modules.

---

## 2. Current Architecture

### 2.1 Service Topology

The system is a service-oriented monorepo consisting of three independently runnable applications orchestrated by Docker Compose:

| Service | Technology | Role |
|---|---|---|
| **backend** | NestJS 11 + Prisma 7 | Stateful orchestrator: auth, RBAC, business logic, queue |
| **ai-service** | FastAPI + InsightFace + ONNX | Stateless AI inference: liveness detection, face embedding |
| **web** | Next.js | Student/lecturer/admin UI, MediaPipe client-side face crop |
| **postgres** | PostgreSQL 18 + PostGIS + pgvector | Relational store, geospatial data, face embeddings |
| **redis** | Redis 7 | JWT blacklist, refresh token fingerprints, config cache |

### 2.2 Database Layer

- **`student_profile.face_embedding`**: Declared as `Unsupported("vector(512)")` in `prisma/schema.prisma`. Prisma's generated client omits `Unsupported` columns from typed APIs, making raw SQL (`$queryRaw` / `$executeRaw`) mandatory for all vector operations.
- **HNSW Index**: `student_profile_face_embedding_hnsw_idx` using `vector_cosine_ops` is applied in migration `20260721070136_init`. It is available for future 1:N nearest-neighbour searches.
- **`system_configurations`**: Key-value table seeded with `face_recognition.min_confidence = '0.85'` (minimum cosine similarity required for a face match).

### 2.3 Queue Architecture

The attendance check-in endpoint (`POST /attendance/check-in`) is non-blocking. It enqueues a `submit-attendance` job to the `smart-attendance:attendance-queue` BullMQ queue and immediately returns HTTP 202 Accepted. A background `AttendanceProcessor` worker consumes the job asynchronously.

> **⚠️ Current vs. Target:** As of Phase 4, the `AttendanceProcessor` executes only session lookup, enrollment validation, and `attendance.upsert()`. The AI client call and pgvector query are implemented as standalone services but have **not yet been injected or called** from within the processor. The description in Section 2.4 reflects the **target fully-wired design** that will be activated once the remaining pipeline integration work (Section 9.1) is complete.

### 2.4 Biometric Verification Request Flow (Target Architecture)

The diagram below describes the **intended end-to-end pipeline** once all processor steps are wired. Items marked *(planned)* are **not yet implemented** in the current `AttendanceProcessor`. See Sections 5.2, 5.3, and 9.1 for the current implementation state.

```
Student (browser / mobile)
  │
  ├─ MediaPipe crops face to 1:1 → compresses to JPEG buffer
  │
  └─ POST /attendance/check-in  (imageBuffer, sessionId, GPS lat/lng)
       │  [HTTP 202 returned immediately]
       ▼
   BullMQ Queue ─────────────────────────────────────────────────────────────
       ▼  (AttendanceProcessor.process)
   1. Session lookup + enrollment check          ← IMPLEMENTED
   2. IP validation     ← Redis / allowed_network DB     (planned)
   3. GPS geofencing    ← PostGIS ST_DWithin($queryRaw)  (planned)
   4. AiServiceClient.verifyFace(imageBuffer)             (planned)
        └─ POST http://ai-service:8000/api/faces/verify  [multipart/form-data]
        └─ Returns: { isReal, embedding[512], ... }
   5. FaceRecognitionService.verifyStudentFace(studentId, embedding) (planned)
        └─ $queryRaw: face_embedding <=> embedding::vector  AS distance
        └─ similarity = 1 - distance
        └─ isMatch = similarity >= face_recognition.min_confidence
   6. Write attendance + attendance_details + audit_logs  (planned)
```

---

## 3. AI Service Client Module

### 3.1 Objective

`AiClientModule` provides a strongly-typed HTTP abstraction over the FastAPI AI inference container. Its responsibility is limited to:

- serializing a raw image buffer into a `multipart/form-data` HTTP request,
- calling the canonical `POST /api/faces/verify` endpoint,
- deserializing the FastAPI response into a typed NestJS DTO,
- and mapping all error conditions to domain exceptions that the caller (the BullMQ worker) can act upon.

The module does not perform face matching, attend to thresholds, or handle business logic — it is purely an infrastructure adapter.

### 3.2 Implemented Components

#### NestJS Backend (`backend/src/ai-client/`)

| File | Type | Description |
|---|---|---|
| `ai-client.module.ts` | NestJS Module | Imports `HttpModule`, provides and exports `AiServiceClient` |
| `ai-client.service.ts` | Injectable Service | Core HTTP client implementation |
| `interfaces/ai-client.interface.ts` | TypeScript Interface | `IAiServiceClient` contract + `AI_SERVICE_CLIENT` DI token |
| `dto/verify-face-request.dto.ts` | Interface DTO | `{ imageBuffer: Buffer, filename?: string }` |
| `dto/verify-face-response.dto.ts` | Interface DTO | `{ isReal, realScore, fakeScore, embedding: number[], bbox }` |
| `exceptions/ai-client.exceptions.ts` | Domain Exceptions | Four typed exception classes (see §3.4) |
| `ai-client.service.spec.ts` | Jest Unit Tests | 7 test cases |

#### FastAPI AI Service (`ai-service/`)

| File | Type | Description |
|---|---|---|
| `app/routes/verify.py` | FastAPI Router | `POST /api/faces/verify` — stateless liveness + embedding endpoint |
| `app/schemas.py` | Pydantic Models | `VerifyResponse` schema added (with `embedding: list[float]`, `bbox: BBox`) |
| `main.py` | App Entry Point | `verify_router` registered alongside existing `face_router` |

#### Config Layer

| File | Change |
|---|---|
| `src/config/configuration.ts` | Added `aiService.baseUrl` and `aiService.timeoutMs` config namespaces |
| `src/config/env.validation.ts` | Added `AI_SERVICE_URL` (required `@IsString`) and `AI_SERVICE_TIMEOUT_MS` (optional `@IsNumber`) |
| `.env` | Added `AI_SERVICE_URL=http://localhost:8000`, `AI_SERVICE_TIMEOUT_MS=5000` |
| `.env.example` | Documented both variables with Docker-internal hostname guidance |

### 3.3 FastAPI Endpoint: `POST /api/faces/verify`

This new endpoint is responsible exclusively for stateless inference. It does not write to disk and does not interact with any database. Its steps are:

1. **Face detection** — passes the uploaded image through InsightFace (`buffalo_l`) to obtain bounding boxes and raw embeddings. Enforces exactly one detected face.
2. **Liveness detection** — if `FAS_ENABLED=true`, passes the detected face region through the MiniFASNetV2 ONNX model. If the anti-spoof score falls below `FAS_THRESHOLD` (default `0.6`), the request is rejected immediately.
3. **Embedding extraction** — serializes the 512-dimensional float32 ArcFace vector to a JSON `list[float]` for transmission to NestJS.
4. **Response** — returns a `VerifyResponse` Pydantic model containing: `is_real`, `real_score`, `fake_score`, `embedding`, and `bbox`.

### 3.4 Request Flow in NestJS

1. The BullMQ worker receives a job containing the raw JPEG image buffer.
2. `AiServiceClient.verifyFace({ imageBuffer, filename })` is called.
3. The service instantiates a `form-data` object, appending the buffer with `Content-Type: image/jpeg`.
4. `HttpService.post()` (Axios, provided by `@nestjs/axios`) submits a single HTTP POST to `${aiService.baseUrl}/api/faces/verify` with a configured `timeout`.
5. The raw Axios observable is resolved via `firstValueFrom()` (RxJS).
6. The FastAPI snake_case response fields (`is_real`, `real_score`, etc.) are mapped to camelCase TypeScript properties before returning.

### 3.5 Error Handling

The module implements a deterministic four-case error mapping based on HTTP status codes and the `error_code` JSON discriminator returned by FastAPI.

| Condition | FastAPI Response | NestJS Exception | Retryable? |
|---|---|---|---|
| No face in image | HTTP 400, `error_code: NO_FACE_DETECTED` | `NoFaceDetectedException` | No |
| More than one face | HTTP 400, `error_code: MULTIPLE_FACES_DETECTED` | `MultipleFacesDetectedException` | No |
| Anti-spoof check failed | HTTP 403, `error_code: SPOOF_DETECTED` | `LivenessFailedException(realScore)` | No |
| Server / infrastructure failure | HTTP 5xx | `AiServiceUnavailableException` | Yes — BullMQ retries |
| Network timeout or connection refused | No HTTP response (AxiosError, no `.response`) | `AiServiceUnavailableException` | Yes — BullMQ retries |
| Malformed multipart request | HTTP 422 *(FastAPI automatic validation)* | `AiServiceUnavailableException` ⚠️ **misclassified** | Incorrectly marked retryable |

**Non-retryable exceptions** (`NoFaceDetectedException`, `MultipleFacesDetectedException`, `LivenessFailedException`) are domain-level validation results. The same image will produce the same outcome on every retry; retrying is wasteful and misleading. These exceptions propagate to the BullMQ worker, which records the failure reason in `audit_logs` and does not re-enqueue the job.

**Retryable exceptions** (`AiServiceUnavailableException`) signal a transient infrastructure failure. The BullMQ job is allowed to be retried via the existing `AttendanceService.enqueueCheckIn()` job options (`ATTENDANCE_QUEUE_RETRY_ATTEMPTS = 3`, `ATTENDANCE_QUEUE_RETRY_DELAY_MS = 2000`, strategy: `exponential`).

**Single-attempt policy:** `AiServiceClient` itself performs zero internal HTTP retries. One call, one result. The entire retry responsibility is delegated to BullMQ to avoid compounded retry amplification (e.g., $3_{\text{HTTP}} \times 3_{\text{BullMQ}} = 9$ total calls per job).

> **⚠️ Known Gap — HTTP 422 misclassification:** FastAPI automatically emits HTTP 422 when the multipart `file` field is absent or structurally invalid. The `AiServiceClient` catch block handles `status === 400` and `status === 403` explicitly. Any other status — including 422 — falls through to `throw new AiServiceUnavailableException(err)`, incorrectly classifying a deterministic client-side input failure as a retryable infrastructure error. No dedicated 422 exception class exists, and no unit test covers this case. This is a known gap to be addressed in a future patch.

### 3.6 Configuration

| Environment Variable | Required | Default | Description |
|---|---|---|---|
| `AI_SERVICE_URL` | Yes | `http://localhost:8000` | Base URL of the FastAPI container. In Docker Compose, set to `http://ai-service:8000`. |
| `AI_SERVICE_TIMEOUT_MS` | No | `5000` | Per-request HTTP timeout in milliseconds. Must be between 500 ms and 30 000 ms. |

Both values are validated by the startup `EnvironmentVariables` class using `class-validator` decorators. A missing `AI_SERVICE_URL` causes a hard startup failure rather than a runtime error.

### 3.7 Verification Performed

**Unit tests** (`ai-client.service.spec.ts`) — 7 test cases using `@nestjs/testing` with `HttpService` mocked via `jest.fn()`:

| Test | Scenario |
|---|---|
| HTTP 200 response | Verifies camelCase field mapping; validates embedding length = 512 |
| HTTP 400, `NO_FACE_DETECTED` | Confirms `NoFaceDetectedException` is thrown |
| HTTP 400, `MULTIPLE_FACES_DETECTED` | Confirms `MultipleFacesDetectedException` is thrown |
| HTTP 403, `SPOOF_DETECTED` | Confirms `LivenessFailedException` with `realScore` propagated |
| HTTP 500 | Confirms `AiServiceUnavailableException` thrown |
| Network timeout (no `.response`) | Confirms `AiServiceUnavailableException` thrown |
| Single-attempt enforcement | Confirms `httpService.post` called exactly once per invocation |

---

## 4. pgvector Face Recognition Service

### 4.1 Objective

`FaceRecognitionModule` provides the business logic for evaluating whether a submitted face embedding sufficiently matches the registered face embedding of a specific student. It encapsulates:

- embedding serialization from TypeScript `number[]` to the PostgreSQL vector literal format,
- dynamic threshold resolution from the `system_configurations` table with Redis caching,
- 1:1 native SQL Cosine distance comparison using pgvector,
- and biometric profile registration (storing new embeddings).

### 4.2 Data Model

**Table:** `student_profile`
**Column:** `face_embedding VECTOR(512) NULL`

The column uses the `pgvector` extension's `VECTOR(512)` type, storing 512-dimensional ArcFace embeddings generated by InsightFace's `buffalo_l` model. The column is nullable — a student may exist in the system without having yet registered a face profile. This case is explicitly handled by the service.

**Prisma representation:**

```prisma
model StudentProfile {
  studentId     String                      @id @db.Uuid
  faceEmbedding Unsupported("vector(512)")? @map("face_embedding")
  user          User @relation(...)
}
```

Because `Unsupported(...)` columns are excluded from Prisma's generated TypeScript types and client methods, all read and write operations on `face_embedding` are performed via raw SQL tagged templates: `$queryRaw` for reads and `$executeRaw` for writes.

**PostgreSQL wire format:** pgvector accepts and returns vector literals as the string `'[v1,v2,...,v512]'`. The `vector.utils.ts` utility module handles serialization and deserialization between this format and TypeScript `number[]`.

### 4.3 Similarity Calculation

#### Distance Metric

The Cosine distance operator `<=>` provided by pgvector returns the Cosine distance $d \in [0, 2]$, where $d = 0$ indicates identical vectors and $d = 2$ indicates perfectly opposite vectors.

#### Approved Formula

$$\text{similarity} = 1 - \text{distance}$$
$$\text{isMatch} = \text{similarity} \geq \text{min\_confidence}$$

This is the convention established by the project's approved architecture decisions. Similarity is expressed in the range $[−1, 1]$, with values close to $1.0$ indicating a strong match.

#### Example

For a stored embedding and an incoming query embedding:
- pgvector returns `distance = 0.08`
- `similarity = 1 - 0.08 = 0.92`
- With `min_confidence = 0.85`: `0.92 >= 0.85 → isMatch = true`

#### Result Shape

The `FaceMatchResultDto` returned by `verifyStudentFace` carries:
- `isMatch: boolean` — the final attendance decision
- `distance: number | null` — raw pgvector distance
- `similarity: number | null` — computed $1 - d$
- `minConfidenceThreshold: number` — the threshold that was applied
- `failureReason?: 'NOT_REGISTERED' | 'LOW_SIMILARITY'` — discriminated reason when `isMatch = false`

### 4.4 Configuration

**Configuration key:** `face_recognition.min_confidence`
**Table:** `system_configurations` (PK = `config_id`)
**Seeded value:** `'0.85'`

**Semantics:** The value represents the **minimum Cosine similarity** (not distance) that must be satisfied for a face match to be accepted. A value of `0.85` means the submitted face vector must achieve at least 85% cosine alignment with the stored profile vector.

This key was seeded in `backend/prisma/seed.ts` and is admin-configurable via the `system_configurations` table. The description column reads: _"Minimum cosine similarity score (0–1) required to accept a face recognition match. Values below this threshold are treated as unrecognised."_

**Threshold Resolution:** The service resolves the threshold at verification time via a four-stage resolution chain:

1. **Override precondition** — If the caller supplies `overrideThreshold`, it is returned immediately, bypassing the cache and DB entirely. This is not a fallback stage but a precondition escape hatch.
2. **Redis cache** — Key `config:face_recognition.min_confidence`, TTL: 300 seconds. Returns the cached float if present and finite.
3. **`system_configurations` DB row** — `configId = 'face_recognition.min_confidence'`. The parsed float is returned and the Redis cache is back-filled.
4. **Hard-coded default `0.85`** — Applied if the DB row is absent or its value cannot be parsed as a finite float.

The Redis cache is back-filled on every DB hit. This design ensures that an administrator can update the threshold in the database and it will propagate within 5 minutes without a backend restart.

### 4.5 Query Strategy

#### 1:1 Verification Query

```sql
SELECT
  student_id::text                              AS "studentId",
  (face_embedding <=> ${vectorStr}::vector)     AS "distance"
FROM student_profile
WHERE student_id = ${studentId}::uuid
  AND face_embedding IS NOT NULL
```

This query is executed via Prisma's `$queryRaw` tagged template. Prisma's parameterized template sanitizes all interpolated values to prevent SQL injection. The explicit `::uuid` and `::vector` casts are required because the parameters are transmitted as strings.

#### Registration Query

```sql
UPDATE student_profile
SET face_embedding = ${vectorStr}::vector
WHERE student_id = ${studentId}::uuid
```

Executed via `$executeRaw`. The method verifies that at least one row was affected; if `affectedRows === 0`, it throws an error indicating the student profile does not exist.

### 4.6 Performance Considerations

**Index usage for 1:1 verification:** The verification query filters on `student_id`, the primary key of `student_profile`. PostgreSQL uses the B-Tree primary key index to perform an O(1) row lookup. The `<=>` Cosine distance is then computed in-memory on the single matched row. **The HNSW index is not invoked for this query pattern.**

**HNSW Index:** The migration applies `CREATE INDEX student_profile_face_embedding_hnsw_idx ON student_profile USING hnsw (face_embedding vector_cosine_ops)`. This index is specifically designed for approximate nearest-neighbour (ANN) search across many vectors — the 1:N identification use case. It is preserved in the schema for future use cases (e.g., lecturer-side identification of an unregistered student) but is not required for the current 1:1 check-in verification.

**Embedding serialization overhead:** The `formatVectorForPg()` function serializes a 512-float array to a PostgreSQL vector string literal on every call. This is a CPU-local string operation with negligible latency compared to the network round-trip to the AI service.

**Threshold caching:** Resolving the threshold from Redis (in-memory, sub-millisecond) rather than PostgreSQL on every check-in eliminates per-verification database round-trips for configuration reads.

### 4.7 Verification Performed

**Unit tests** (`face-recognition.service.spec.ts`) — 17 test cases:

| Group | Test Cases |
|---|---|
| `formatVectorForPg` | Valid 512-dim array formats correctly; throws on wrong dimension (256); throws on NaN; throws on Infinity |
| `parsePgVector` | Round-trips through `formatVectorForPg` preserving values to 8 decimal places; throws on wrong dimension in string |
| `resolveMinConfidence` | Override bypasses cache/DB; Redis hit returns parsed float; DB hit back-fills Redis; null DB row returns 0.85 default |
| `verifyStudentFace` | Distance 0.08 → similarity 0.92 → `isMatch=true`; distance 0.20 → similarity 0.80 → `isMatch=false, LOW_SIMILARITY`; empty query result → `NOT_REGISTERED`; override threshold respected without Redis/DB call |
| `registerStudentFace` | `$executeRaw` called once; `affectedRows=0` throws correctly; wrong-dimension embedding throws before SQL |

---

## 5. Integration with Attendance Pipeline

### 5.1 Student Identity Source

The student's `userId` (UUID) is extracted from the JWT access token payload (`req.user.sub`) by the `JwtAuthGuard`. This ID is passed as `studentId` to `AttendanceService.enqueueCheckIn()` and propagated into the BullMQ job payload. At no point does the biometric pipeline rely on user-submitted claims for identity — the enrolled student ID comes exclusively from the cryptographically-verified token.

### 5.2 Current Processor Implementation

The `AttendanceProcessor` worker (`attendance.processor.ts`) currently implements the following steps:

1. **Session lookup** — Confirm the `class_session` row exists and retrieve its `sectionId`.
2. **Enrollment check** — Confirm the student is enrolled in the session's class section.
3. **`attendance` upsert** — Write or update the `attendance` row with `status = AttendanceStatus.pending`.
4. Return `{ attendanceId, status }`.

> **⚠️ Important:** As of Phase 4, the `AttendanceProcessor` does **not** call `AiServiceClient`, `FaceRecognitionService`, or any geofencing/network validation step. The processor constructor injects only `PrismaService`. The `AiClientModule` and `FaceRecognitionModule` are registered in `AppModule` and their services are fully implemented and tested in isolation, but they have not yet been wired into the processor's `process()` method. The following steps are **planned but not yet implemented**:
> - IP network validation
> - GPS geofencing (PostGIS `ST_DWithin`)
> - `AiServiceClient.verifyFace()` call
> - `FaceRecognitionService.verifyStudentFace()` comparison
> - `attendance_details` record write
> - `audit_logs` write

### 5.3 Data Written (Current Behavior)

The processor currently writes **one record** on any successful job completion:

- **`attendance`**: upserted with `status = AttendanceStatus.pending`, `checkInMethod`, `note`, `checkedInAt` (create path only), and `updatedBy`.

No `attendance_details`, `audit_logs`, confidence score, or recognition result is written by the current processor implementation.

---

## 6. Security Considerations

### 6.1 Internal Service Communication

The FastAPI AI service is not exposed to the public internet. NestJS communicates with it over Docker's internal bridge network using the internal hostname `http://ai-service:8000`. Requests originate exclusively from the NestJS BullMQ worker running inside the same Docker network.

### 6.2 Input Validation

- **FastAPI side:** All image inputs are received as `UploadFile` objects. FastAPI validates the request structure via Pydantic, returning HTTP 422 for malformed payloads automatically.
- **NestJS side:** The `AI_SERVICE_URL` environment variable is validated at startup via `class-validator`. A misconfigured or absent URL causes a hard boot failure with a descriptive error message, preventing silent misconfiguration.

### 6.3 Embedding Exposure

The 512-dimensional face embedding is transmitted between services as a JSON array over the internal Docker network and is never written to a log file. The embedding stored in PostgreSQL (`student_profile.face_embedding`) cannot be read by Prisma's generated client (it is `Unsupported`), which means it is not accidentally included in any Prisma `findMany()` or `findUnique()` response sent to the frontend.

### 6.4 SQL Injection Prevention

All pgvector raw SQL queries use Prisma's tagged template literals (`$queryRaw\`...\``). Prisma's driver parameterizes all template interpolations, preventing SQL injection in both the vector string and the UUID parameters. Explicit `::uuid` and `::vector` PostgreSQL type casts are applied to ensure the database rejects malformed inputs at the type level.

### 6.5 Timeout Protection

The AI service HTTP client enforces a hard timeout (`AI_SERVICE_TIMEOUT_MS`, default 5000 ms) on every request. A hung FastAPI process will not block the BullMQ worker thread indefinitely. Timeout failures are classified as `AiServiceUnavailableException` and trigger job retry with backoff.

### 6.6 Fail-Fast on Startup

The `AI_SERVICE_URL` variable is validated using the `class-validator` `@IsString()` + `@IsNotEmpty()` combination in `EnvironmentVariables`. If the variable is absent, the application refuses to start. This prevents silent failures where the AI client silently calls an empty or incorrect URL in production.

### 6.7 No Raw Image Persistence

The `POST /api/faces/verify` endpoint processes the image buffer entirely in memory and returns the result without writing to disk. The NestJS worker receives the embedding as a transient in-memory value used only for the duration of the BullMQ job. This design limits biometric data exposure to the scope of a single request lifecycle.

---

## 7. Testing Summary

### 7.1 Unit Tests

All unit tests are implemented using Jest with `@nestjs/testing`. External dependencies (`HttpService`, `PrismaService`, `RedisService`) are replaced with `jest.fn()` mocks, ensuring tests are fully isolated and execute without network or database connectivity.

**`ai-client.service.spec.ts`** — 7 tests:
- Happy-path response deserialization and camelCase mapping
- Error code differentiation: `NO_FACE_DETECTED` vs `MULTIPLE_FACES_DETECTED` (both HTTP 400)
- Liveness failure with `realScore` propagation
- 5xx server error mapped to retryable exception
- Network timeout mapped to retryable exception
- Enforced single HTTP call per `verifyFace()` invocation

**`face-recognition.service.spec.ts`** — 17 tests:
- Vector serialization: valid formatting, dimension enforcement, NaN/Infinity rejection
- Vector deserialization: round-trip accuracy, dimension validation on string parse
- Threshold resolution: override, Redis hit, DB hit with cache write-back, default fallback
- 1:1 verification: match pass, match fail with `LOW_SIMILARITY`, unregistered student (`NOT_REGISTERED`), custom override threshold
- Registration: successful update, zero-rows-affected error, pre-SQL dimension check

**Total: 24 tests, 2 test suites, 0 failures.**

### 7.2 Build Verification

`npx nest build` was executed after all files were written. The build completed with **zero TypeScript compilation errors**. One compile error was encountered during development (`form-data` namespace import incompatible with CommonJS output) and was resolved by switching to a `require()` import with type annotation.

### 7.3 Manual Testing

The FastAPI AI service's existing endpoints (`/api/faces/register`, `/api/faces/recognize`) were already verified as functional via Docker and the Swagger UI (`http://localhost:8000/docs`) in a previous implementation phase. The new `POST /api/faces/verify` endpoint follows the identical face detection and anti-spoof pipeline used by those existing endpoints and would appear in the Swagger UI upon container restart.

### 7.4 Threshold Edge Cases Covered

The unit tests explicitly cover the boundary between match and no-match:

| Scenario | Distance | Similarity | Threshold | Expected |
|---|---|---|---|---|
| Clear match | 0.08 | 0.92 | 0.85 | `isMatch=true` |
| Clear failure | 0.20 | 0.80 | 0.85 | `isMatch=false, LOW_SIMILARITY` |
| Custom threshold (relaxed) | 0.18 | 0.82 | 0.80 | `isMatch=true` |

---

## 8. Challenges and Resolutions

### 8.1 `form-data` CommonJS Compatibility

**Challenge:** The `form-data` npm package ships with TypeScript declaration files where `FormData` is a class exported as the module's default. When imported using `import * as FormData from 'form-data'` (namespace-style import), TypeScript infers the type as a namespace object rather than a constructor, producing error `TS2351: This expression is not constructable`. This is a known incompatibility between ESM type declarations and CommonJS module output required by NestJS.

**Resolution:** The import was replaced with a `require()` call cast to the correct type: `const FormData = require('form-data') as typeof import('form-data')`. A `@typescript-eslint/no-require-imports` ESLint suppression comment was added to acknowledge the intentional deviation from the import standard. This is a recognized pattern for CJS-only packages in TypeScript strict mode.

### 8.2 Prisma `Unsupported` Type Constraint

**Challenge:** The `face_embedding VECTOR(512)` column is annotated as `Unsupported("vector(512)")` in `schema.prisma`. This causes Prisma to omit the column entirely from the generated TypeScript client. Standard Prisma `update()` and `findUnique()` methods cannot read or write the column, and there is no pgvector operator support in the Prisma query API.

**Resolution:** All vector operations were implemented using Prisma's raw SQL escape hatches: `$queryRaw` for the distance computation (which returns typed rows via TypeScript generics) and `$executeRaw` for the embedding update. Prisma's tagged template parameterization is used throughout to maintain injection safety. This constraint was anticipated in the project's Phase 1 Context Record and the schema design explicitly documented it.

### 8.3 Threshold Semantics Misalignment (Corrected During Planning)

**Challenge:** An early version of the implementation plan proposed the configuration key `FACIAL_CONFIDENCE_THRESHOLD` with a value of `0.40` representing a maximum Cosine *distance*. This conflicted with the existing seeded configuration in `backend/prisma/seed.ts`, which uses the key `face_recognition.min_confidence` with a value of `'0.85'` representing a minimum Cosine *similarity*.

**Resolution:** A structured fact-check review was conducted against the seed file before any code was written. The plan was corrected to use the seeded key and similarity semantics (`similarity = 1 - distance; isMatch = similarity >= 0.85`). The implementation was then written from the outset with the correct semantics, avoiding a silent logic defect in production.

### 8.4 Compounded Retry Risk

**Challenge:** An initial design proposed retry logic at both the `AiServiceClient` level (3 HTTP retries) and the BullMQ worker level (3 job attempts), creating a potential 9-call amplification per failed check-in attempt.

**Resolution:** A single-retry-layer policy was adopted. `AiServiceClient` makes exactly one HTTP attempt. Deterministic 4xx failures (`NoFaceDetectedException`, `LivenessFailedException`) throw `HttpException` subclasses that propagate to the worker as non-retryable errors. Only transient infrastructure failures (`AiServiceUnavailableException`) propagate as retryable errors, delegating all retry scheduling to BullMQ's exponential backoff configuration.

---

## 9. Remaining Work / Future Improvements

### 9.1 `AiServiceClient` and `FaceRecognitionService` Integration into `AttendanceProcessor`

The `AttendanceProcessor.process()` method currently does not call `AiServiceClient.verifyFace()` or `FaceRecognitionService.verifyStudentFace()`. Both services are registered in `AppModule`, fully implemented, and unit-tested, but they have not been injected into the processor or wired into the job execution flow. This is the highest-priority remaining integration task.

### 9.2 Network, GPS, `attendance_details`, and `audit_logs` Writes

Following biometric integration, the processor requires:
- IP network validation against `allowed_network` entries.
- GPS geofencing via PostGIS `ST_DWithin` (raw SQL).
- `attendance_details` write (including `confidence`, `recognitionResult`, `ipAddress`, `studentLocation` as `GEOGRAPHY(Point,4326)` via `$executeRaw`).
- `audit_logs` write with JSONB payload.

### 9.3 HTTP 422 Exception Mapping in `AiServiceClient`

HTTP 422 responses from FastAPI (malformed multipart payload — missing or invalid `file` field) are currently misclassified as `AiServiceUnavailableException` (retryable). A dedicated non-retryable exception (e.g., `InvalidRequestException`) and a corresponding `status === 422` branch in `AiServiceClient.verifyFace()` is needed, along with a unit test for this case.

### 9.4 1:N Identification Search

The HNSW index on `face_embedding` is available but unused. A `findTopMatchingStudents()` method (nearest-neighbour search across enrolled students in a section) may be required for a future lecturer-side identification feature. The vector utilities and pgvector service layer are structured to support this extension.

### 9.5 Integration Tests Against Live Services

The current test suite uses mocked dependencies. Integration tests that exercise the FastAPI `/api/faces/verify` endpoint against a real Docker container, and the pgvector service against a test PostgreSQL database with seeded vector data, would strengthen confidence before a production deployment.

### 9.6 AI Service Inter-Container Authentication

The FastAPI service currently accepts requests without authentication, relying exclusively on Docker network isolation. A shared secret (e.g., an `X-Internal-Token` request header) or mTLS between the NestJS backend and the AI service would add a defence-in-depth layer for environments where Docker network isolation is insufficient.

### 9.7 Threshold Cache Invalidation on Admin Update

When an administrator updates `face_recognition.min_confidence` via the system configuration UI (planned in Phase 7), the Redis cache entry (`config:face_recognition.min_confidence`) will not be invalidated until the 300-second TTL expires. A cache invalidation hook on the configuration write path would ensure the new threshold takes effect immediately.

---

## 10. Conclusion

This implementation phase delivers the two core modules of the biometric verification integration layer for the Smart Attendance System: **`AiClientModule`** and **`FaceRecognitionModule`**.

`AiClientModule` provides a typed, single-retry-layer HTTP client for the FastAPI AI inference service. It implements structured error handling for the three explicitly defined domain failures (no face detected, multiple faces, spoof detected) and correctly marks transient infrastructure failures as retryable via BullMQ. One known gap remains: HTTP 422 responses from FastAPI (malformed multipart payload) fall through to the retryable `AiServiceUnavailableException` path and are currently misclassified as infrastructure failures. This is documented in Sections 3.5 and 9.3.

`FaceRecognitionModule` provides a native pgvector Cosine similarity matching service, using raw SQL for compatibility with Prisma's `Unsupported` column constraints, with Redis-cached threshold resolution aligned to the seeded database configuration.

Both modules are registered in the application dependency injection container, pass a zero-error TypeScript build, and are covered by 24 unit tests. The implementation adheres to the established architectural constraints: stateless AI service design, single-source-of-truth embedding storage in PostgreSQL, BullMQ-based asynchronous processing, and no hardcoded credentials or thresholds.

As of Phase 4, the two modules are implemented and tested in isolation. Integration into the full attendance check-in pipeline — including processor injection, network/GPS validation, and `attendance_details` writes — remains the primary next step before biometric check-in becomes end-to-end functional.
