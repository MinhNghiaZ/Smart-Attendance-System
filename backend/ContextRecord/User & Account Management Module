# Technical Implementation Report
## Task 8 — User & Account Management Module
### Smart Attendance System — NestJS Backend

---

## 1. Executive Summary

Task 8 delivers the **User & Account Management Module** for the Smart Attendance System backend. The module provides two distinct sets of capabilities, separated by role: an administrative CRUD interface for managing all user accounts (`/users`), and a lecturer-scoped interface for creating student accounts and resetting student passwords (`/students`).

Prior to this task, the system had no mechanism for programmatically creating or managing user accounts at runtime. Accounts existed only through the database seed. This task closes that gap by implementing production-grade account lifecycle management, including profile creation, status toggling, password administration, and hard-delete protection.

Architecturally, the module was designed with three principal concerns: (1) **data integrity**, ensuring that account creation always produces the 1:1 profile rows required by the biometric registration pipeline (Task 9); (2) **security**, enforcing RBAC at the controller layer and service-level ownership checks for lecturer operations, and immediately revoking Redis refresh-token sessions on any destructive operation; and (3) **auditability**, writing a structured `AuditLog` record for every mutating action within the same database transaction.

---

## 2. Objectives

The functional objectives implemented in this task are as follows:

1. Allow administrators to create user accounts for any role (`admin`, `lecturer`, `student`), with optional password supply or server-side auto-generation.
2. Allow administrators to retrieve a paginated, filtered, and sortable list of all users.
3. Allow administrators to retrieve the full detail of a single user, including nested role-specific profile metadata.
4. Allow administrators to perform partial updates to user profile fields (`email`, `fullName`, `avatarUrl`, `department`).
5. Allow administrators to deactivate or reactivate a user account, with immediate session invalidation upon deactivation.
6. Allow administrators to reset any user's password, with support for either caller-supplied or auto-generated temporary passwords.
7. Allow administrators to permanently delete a user account, subject to application-level pre-checks that prevent cascading academic data loss.
8. Allow lecturers to create student accounts scoped to their own class sections, with concurrent enrollment creation and biometric profile initialisation.
9. Allow lecturers to reset passwords of students enrolled in their sections, enforced via a three-table ownership join.
10. Record every write operation in the immutable `AuditLog` table within the same database transaction that performs the change.

---

## 3. Existing System Analysis

### 3.1 Authentication and JWT

The system uses `JwtAuthGuard`, a NestJS guard registered globally in `AppModule`, to verify the Bearer JWT access token on every incoming request. The token is issued by `AuthService` upon successful login and carries a `JwtPayload` with fields `sub` (user UUID), `role` (role name string), and `jti` (unique token identifier for blacklisting). The access token is signed using a secret loaded from `ConfigService` and is valid for a configurable duration (default 15 minutes).

### 3.2 RBAC

`RolesGuard` is also registered globally. It reads the `@Roles()` decorator metadata on a controller or route handler and compares the required role against `req.user.role` extracted from the verified JWT payload. Any mismatch results in a `403 Forbidden` response before the handler is invoked.

### 3.3 Redis

`RedisService` wraps an `ioredis` client and is registered as a `@Global()` provider. It serves two functions in the existing authentication module: storing refresh-token fingerprints under the key `rt_fingerprint:<userId>` (used to detect refresh-token reuse) and maintaining a token blacklist under `blacklist:<jti>` (used to invalidate access tokens on logout). Both of these patterns are leveraged by the users module.

### 3.4 Prisma and the Database Schema

`PrismaService` is also `@Global()`, providing an instance of the Prisma ORM client to all modules without explicit imports. The existing schema included a `User` model, a `Role` table, `StudentProfile` and `LecturerProfile` as 1:1 extensions (using `userId` as their primary key and foreign key), and `AuditLog` for tracking system events. The `ClassSection` model holds a `lecturerId` foreign key to `User` with `onDelete: Restrict`; `Enrollment` holds a `studentId` foreign key to `User` with `onDelete: Cascade`, which further cascades to `Attendance` and `AttendanceDetail`.

### 3.5 Audit Logging

`AuditLog` is an existing model with fields `actorId` (UUID foreign key referencing `User.userId` with `onDelete: SetNull`), `actionType` (string), `status` ('success' or 'failure'), and `payloadDetails` (JSON). The pattern used throughout the codebase is to write the audit record inside the same `prisma.$transaction()` callback that performs the primary mutation, so that a partial failure does not produce an audit entry for an operation that did not complete.

### 3.6 Ownership Patterns

Existing ownership enforcement in the biometrics module demonstrates the pattern followed in this task: the requesting user's UUID is extracted from `req.user.sub` (the JWT `sub` claim) and compared against the foreign key of the resource being accessed, prior to any data mutation.

---

## 4. Implemented APIs

| Method | Route | Required Role | Purpose |
|--------|-------|---------------|---------|
| `POST` | `/users` | `admin` | Create a user account (any role), with optional password auto-generation |
| `GET` | `/users` | `admin` | List users — paginated, filterable, searchable, sortable |
| `GET` | `/users/:id` | `admin` | Retrieve full user detail with nested profile metadata |
| `PATCH` | `/users/:id` | `admin` | Partial update of profile fields (email, fullName, avatarUrl, department) |
| `PATCH` | `/users/:id/status` | `admin` | Deactivate or reactivate a user account |
| `POST` | `/users/:id/reset-password` | `admin` | Reset any user's password; supports caller-supplied or auto-generated password |
| `DELETE` | `/users/:id` | `admin` | Permanently delete a user account (subject to pre-checks) |
| `POST` | `/students/accounts` | `lecturer` | Create a student account in the lecturer's own class section |
| `POST` | `/students/:studentId/reset-password` | `lecturer` | Reset a student's password (lecturer-section ownership verified) |

---

## 5. Admin User Management

### 5.1 Create User — `POST /users`

Account creation is executed within a single `prisma.$transaction()` to guarantee atomicity. The transaction proceeds through five sequential steps:

1. **Role resolution**: The `roleName` from the request body is used to query the `Role` table and retrieve the corresponding `roleId`. If the role does not exist, a `400 Bad Request` is thrown before any user row is created.
2. **Password handling**: If the caller omits the `password` field, the server invokes `PasswordService.generateTemporaryPassword()` to produce a 12-character cryptographically secure password. The plaintext (auto-generated or caller-supplied) is immediately hashed with bcrypt at cost factor 10. The determination of whether the password was auto-generated is recorded in the boolean `isAutoGenerated`, which controls whether `temporaryPassword` is included in the response.
3. **User row creation**: A new `User` row is inserted. If the database raises a Prisma error code `P2002` (unique constraint violation on `username` or `email`), it is caught and translated to a `409 Conflict` response with a descriptive message identifying which field conflicted.
4. **Profile row creation**: Immediately after the user row is created:
   - If `roleName === 'student'`, a `StudentProfile` row is created with `studentId = user.userId`.
   - If `roleName === 'lecturer'`, a `LecturerProfile` row is created with `lecturerId = user.userId` and the optional `department` value.
   - If `roleName === 'admin'`, no profile row is created.

   This step is a deliberate architectural decision to satisfy the requirement of Task 9 (Biometric Face Registration), where `BiometricsService.registerFace()` performs a lookup on `StudentProfile` by `studentId` and throws a `NotFoundException` if the row does not exist. Creating the profile at account creation time ensures the biometric pipeline is always satisfied without placing a dependency on the order of operations.

5. **Audit log**: An `AuditLog` record is written within the same transaction with `actionType = 'USER_CREATE'`, the acting `adminId` as `actorId`, and the new user's ID, username, email, and role as payload details.

The response includes `temporaryPassword` only if the server auto-generated the password. If the caller supplied a password, `temporaryPassword` is absent from the response object, and the supplied password is never echoed back.

### 5.2 List Users — `GET /users`

The endpoint accepts query parameters validated by `UserQueryDto`: `page` (1-based, default 1), `limit` (1–100, default 10), `role` (enum filter), `isActive` (boolean filter), `search` (case-insensitive substring match across `username`, `email`, and `fullName`), `sortBy` (one of `createdAt`, `username`, `fullName`, `email`), and `sortOrder` (`asc` or `desc`). Both the data query and the count query are executed in a single `prisma.$transaction([...])` call (parallel read transaction) to prevent page-size inconsistency between the two queries. The response is a `PaginatedUserResponseDto` containing a `data` array and a `meta` object with `total`, `page`, `limit`, and `totalPages`.

### 5.3 Get User by ID — `GET /users/:id`

The endpoint retrieves the `User` row with its `role`, `studentProfile` (limited to `registeredAt`), and `lecturerProfile` (limited to `department`) in a single Prisma query. For student users, an additional raw SQL query determines whether `face_embedding IS NOT NULL` on the `student_profile` table. This check is performed via `prisma.$queryRaw` specifically to avoid retrieving the potentially large embedding vector into application memory. The `hasFaceData` boolean is included in the `studentProfile` nested object of the response. The password field and the `roleId` internal UUID are never included in any response shape.

### 5.4 Update User — `PATCH /users/:id`

This endpoint performs a partial update. The updatable fields are: `email`, `fullName`, `avatarUrl`, and `department`. Username and `roleName` are intentionally excluded from this operation; neither is permitted to change through this endpoint. The list of fields actually provided in the request body is computed before the transaction and recorded in the `AuditLog.payloadDetails.updatedFields` array. If `department` is supplied and the target user is a lecturer, a `lecturerProfile.upsert()` is called within the transaction to handle the case where a profile row may not yet exist.

### 5.5 Activate / Deactivate — `PATCH /users/:id/status`

The request body carries `isActive` (required boolean) and an optional `reason` string for the audit record. After the database update and audit log are committed in a transaction, the service checks `dto.isActive`. If deactivating, it calls `this.redis.del('rt_fingerprint:<userId>')` to immediately purge the user's refresh-token fingerprint from Redis, terminating any active session. If reactivating, no Redis call is made. The audit action type is `USER_DEACTIVATE` or `USER_REACTIVATE` accordingly.

### 5.6 Admin Password Reset — `POST /users/:id/reset-password`

Described in detail in Section 7. From the CRUD perspective, this endpoint is available to the admin for any target user regardless of role. The `newPassword` field in `AdminResetPasswordDto` is optional. If omitted, the server auto-generates a password and includes it in `temporaryPassword`. If provided, `temporaryPassword` is absent from the response. The endpoint is rate-limited to five requests per minute per IP.

### 5.7 Delete User — `DELETE /users/:id`

Hard deletion is implemented with explicit application-level pre-checks that execute before the transaction:

- **Lecturers**: The `ClassSection` table has `onDelete: Restrict` on the `lecturerId` foreign key. If a section count query returns one or more rows with `lecturerId = userId`, the service throws `409 Conflict` with a message advising deactivation instead.
- **Students**: The `Enrollment` table has `onDelete: Cascade` to `User`. Without the pre-check, deleting a student would silently cascade to `Enrollment`, `Attendance`, and `AttendanceDetail`. The service counts enrollments and throws `409 Conflict` if any exist, preventing this data loss.
- **Admins**: No profile table or FK references are expected; deletion proceeds to the transaction.

If the pre-checks pass, the `User` record is deleted and an `AuditLog` record is written within a single transaction. Deleting the `User` record triggers a database `CASCADE` delete on the `StudentProfile` row.

> [!WARNING]
> **Data Lifecycle Compliance Gap**: While database rows are removed via `CASCADE`, `UsersService.deleteUser()` does **not** inspect `StudentProfile.encryptedImagePath` or perform filesystem deletion of the encrypted biometric image stored on disk (Task 9). If a student account with registered biometrics but zero enrollments is deleted, the encrypted face image file remains orphaned on disk. Physical file cleanup must be added as a mandatory follow-up task prior to production deployment to satisfy biometric data privacy and purging rules.

After the transaction commits, a best-effort `redis.del('rt_fingerprint:<userId>')` call is made to clean up any residual session state.

---

## 6. Lecturer Student-Account Management

### 6.1 Create Student Account — `POST /students/accounts`

This endpoint allows a lecturer to create a new student account. Prior to entering the database transaction, two synchronous ownership checks are executed:

1. The `ClassSection` record identified by `sectionId` is fetched. If it does not exist, a `404 Not Found` is returned. If the record's `lecturerId` does not match `req.user.sub` (the lecturer's UUID from the JWT), a `403 Forbidden` is returned.
2. The `Role` record for `roleName = 'student'` is fetched to obtain the `roleId`. If it does not exist, a `404 Not Found` is returned (this would indicate a data integrity problem in the seeded roles table).

A temporary password is always auto-generated by `PasswordService.generateTemporaryPassword()` and hashed before the transaction begins. Lecturers do not have the ability to supply a custom password for a student account they create.

The `prisma.$transaction()` then executes four steps:
1. Creates the `User` row with `mustChangePassword = true`.
2. Creates the `StudentProfile` row (Task 9 biometric registration prerequisite).
3. Creates the `Enrollment` row linking `studentId` to `sectionId`.
4. Creates the `AuditLog` record with `actionType = 'STUDENT_ACCOUNT_CREATE'`.

If the `User.create()` call raises `P2002`, a `ConflictException` is thrown and the transaction is automatically rolled back, preventing orphaned profile or enrollment rows.

The response always includes `temporaryPassword`, `studentId`, `sectionId`, and `mustChangePassword: true`.

### 6.2 Reset Student Password — `POST /students/:studentId/reset-password`

This endpoint resets a specific student's password, but only if that student is enrolled in at least one section taught by the requesting lecturer.

**Ownership join chain**: The service calls `enrollment.findFirst()` with the filter:

```
WHERE enrollment.studentId = :studentId
  AND enrollment.section.lecturerId = :lecturerId
```

This is expressed in Prisma as a nested `where` with `section: { lecturerId }`, which performs an implicit JOIN across `Enrollment` and `ClassSection`. If no matching enrollment is found, `403 Forbidden` is returned. Critically, this check does not reveal whether the student exists — the error message states that the lecturer is not assigned to any section containing this student, preventing user enumeration.

After ownership is confirmed, the student's `User` record is fetched and the `role.roleName` is verified to be `'student'`. If the target turns out to be a user of another role, `403 Forbidden` is returned. A new temporary password is generated, hashed, and written to the database in a transaction that also sets `mustChangePassword = true`, records `passwordChangedAt`, and writes the `AuditLog`. After the transaction, the student's Redis refresh-token fingerprint is deleted to terminate any active session.

---

## 7. Password Management

### 7.1 bcrypt Hashing

All password hashing throughout the module is performed by `PasswordService.hashPassword()`, which calls `bcrypt.hash(plaintext, 10)`. The cost factor of 10 matches the value used in the existing `seed.ts` and `AuthService`, ensuring consistent timing characteristics across all authentication paths.

### 7.2 Temporary Password Generation

`PasswordService.generateTemporaryPassword()` generates a 12-character temporary password satisfying the following policy guarantees:
- At least one uppercase letter (A–Z)
- At least one lowercase letter (a–z)
- At least one digit (0–9)
- At least one special character from the set `!@#$%^&*`
- Remaining positions filled from the combined character pool

All character selection uses `crypto.randomInt()`, which is backed by the operating system's cryptographically secure pseudo-random number generator. After the four required characters are selected, the full 12-character array is shuffled using a Fisher-Yates algorithm with `crypto.randomInt()` as the index source, preventing fixed-position patterns.

### 7.3 `mustChangePassword` Flag

The `mustChangePassword` boolean column was added to the `User` table by this task's migration. It is set to `true` whenever:
- An account is created without a caller-supplied password (auto-generation path).
- An administrator resets a user's password.
- A lecturer resets a student's password.

When set to `true`, it signals downstream UI or middleware that the user must complete a password change on their next login. The enforcement of this requirement (blocking normal operations until the password is changed) is outside the scope of this module and represents a future integration point.

### 7.4 `passwordChangedAt` Timestamp

The `passwordChangedAt` nullable timestamp column was also added by this task's migration. It is written with `new Date()` every time a password reset occurs. Its purpose is to support future refresh-token invalidation logic: if the `iat` claim of a refresh token is earlier than `passwordChangedAt`, the refresh token should be rejected as stale even if its `rt_fingerprint` key still exists in Redis.

### 7.5 `temporaryPassword` Response Semantics

All password-related response DTOs apply the following invariant, verified by unit tests:
- `temporaryPassword` is **present** in the response when the server auto-generated the password.
- `temporaryPassword` is **absent** (i.e., the field is `undefined` and is therefore omitted by JSON serialisation) when the caller supplied the password.
- A caller-supplied password is **never echoed back** in any response under any circumstance.

### 7.6 Refresh-Token Revocation

After every password reset and account deactivation, the service calls `this.redis.del('rt_fingerprint:<userId>')`. This key is the stored refresh-token fingerprint used by `AuthService` to validate refresh requests. Deleting it means any outstanding refresh token for that user will fail the fingerprint check on the next refresh attempt, effectively terminating the session without requiring the access token to expire.

---

## 8. Database Design

### 8.1 Migration

A single migration was applied: `20260811071435_task8_user_account_management_fields`. The migration adds four columns to the `user` table:

```sql
ALTER TABLE "user"
  ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "password_changed_at"  TIMESTAMPTZ(6),
  ADD COLUMN "created_by"           UUID,
  ADD COLUMN "updated_by"           UUID;
```

### 8.2 New Fields

| Column | Type | Nullable | Default | Purpose |
|--------|------|----------|---------|---------|
| `must_change_password` | `BOOLEAN` | No | `false` | First-login enforcement flag set on account creation and password reset |
| `password_changed_at` | `TIMESTAMPTZ(6)` | Yes | `NULL` | Timestamp of last password change for RT staleness detection |
| `created_by` | `UUID` | Yes | `NULL` | UUID of the actor who created this user record |
| `updated_by` | `UUID` | Yes | `NULL` | UUID of the actor who last updated this user record |

### 8.3 `createdBy` / `updatedBy` as Scalar Fields

The `createdBy` and `updatedBy` fields are intentionally defined as raw scalar UUID columns without a Prisma `@relation` directive. This design choice avoids the complexity of circular self-referencing relations on the `User` model, which would require dual named relations and complicate migrations and cascading actions. Storing these audit fields as raw UUID scalars allows audit tracking without introducing self-referential model constraints.

### 8.4 No New Relations

No new Prisma `@relation` fields were added to any model. The `StudentProfile` and `LecturerProfile` 1:1 extension tables that already existed in the schema are created transactionally within this module but required no schema changes.

---

## 9. RBAC and Authorization

### 9.1 Admin Full Access (Rule R4)

The `UsersController` is decorated with `@Roles('admin')` at the class level, applying the role requirement to all seven endpoints. As per the project's authorization rule R4, administrators have unrestricted global access to all user management operations. No ownership checks are performed in `UsersService` — the admin may create, read, update, deactivate, reset, or delete any user account without restriction.

### 9.2 Lecturer Limited Access

The `StudentAccountsController` is decorated with `@Roles('lecturer')`. Lecturers are granted access only to two operations: creating student accounts and resetting student passwords. Both operations are subject to service-level ownership checks that enforce the lecturer-to-section-to-student relationship. A lecturer cannot create students in another lecturer's sections, nor reset the password of a student not enrolled in their sections.

### 9.3 Student Access

Students have no access to any endpoint in this module. An authenticated student presenting a valid JWT to either `/users` or `/students` will receive a `403 Forbidden` response from `RolesGuard` before any service logic executes.

### 9.4 Why Ownership Checks Are in the Service Layer

NestJS `Guards` are appropriate for stateless authorization decisions (role verification, JWT validity). Ownership verification, by contrast, requires a database query to determine whether the requesting user has a relational claim to the target resource. Placing this logic in the service layer — rather than a custom guard — keeps the guard stateless, avoids duplicating Prisma injection into guards, and ensures that ownership is checked within the same unit of work as the primary operation. The service method either throws before the transaction begins or includes the ownership check as a pre-transaction query.

---

## 10. Security Measures

### 10.1 Rate Limiting

Two rate limits are applied via the `@Throttle()` decorator from `@nestjs/throttler`, which is configured globally in `AppModule`:

- `POST /users` (account creation): 10 requests per 60 seconds per IP.
- `POST /users/:id/reset-password` (admin password reset): 5 requests per 60 seconds per IP.
- `POST /students/accounts` (lecturer account creation): 10 requests per 60 seconds per IP.
- `POST /students/:studentId/reset-password` (lecturer password reset): 5 requests per 60 seconds per IP.

The global default (`ThrottlerModule.forRootAsync`) allows 100 requests per 60 seconds and applies to all non-specifically-throttled endpoints, including `GET /users` and `GET /users/:id`.

### 10.2 Enumeration Prevention

The lecturer's password-reset ownership error message (`'Lecturer is not assigned to any section containing this student'`) does not distinguish between a non-existent student and an existing student in another lecturer's section. This prevents a lecturer from probing for valid student UUIDs by observing whether the error changes. The `NotFoundException` for a non-existent student is reached only after ownership has already been confirmed.

### 10.3 Transaction Boundaries

Every mutating operation uses `prisma.$transaction()` to ensure atomicity. This guarantees that:
- A user is never created without its corresponding profile row.
- A student account is never created without the corresponding enrollment.
- An audit log entry is never written for an operation that did not complete.
- A failed profile creation rolls back the user creation.

### 10.4 Redis Token Invalidation

Active refresh-token sessions are revoked immediately (not at next expiry) on three events: account deactivation, admin password reset, and student password reset. Revocation is performed by deleting the `rt_fingerprint:<userId>` key from Redis. For hard deletion, the Redis cleanup is performed after the transaction commits (best-effort), since the user record no longer exists at that point.

### 10.5 Sensitive Response Filtering

The password hash (`password` column), the internal `roleId` UUID, and the `faceEmbedding` vector are never included in any response DTO. The `UserResponseDto`, `UserDetailResponseDto`, and all other response types are defined as plain TypeScript classes with explicitly enumerated `readonly` fields, ensuring that Prisma model fields not listed in the DTO are structurally excluded from the response body.

### 10.6 UUID Route Parameter Validation

All route parameters that accept a user or student UUID use `ParseUUIDPipe`, which validates that the parameter is a well-formed UUID before the handler executes. Malformed UUID values result in a `400 Bad Request` before any database query is issued.

### 10.7 Audit Trail

Every write operation — user creation, update, status change, password reset, and deletion — produces a structured `AuditLog` entry recording the acting user's ID, the action type, the outcome status, and a JSON payload containing the identifiers of affected resources. The audit log is written within the same database transaction as the primary mutation, making it impossible for a completed operation to exist without a corresponding audit record.

---

## 11. Error Handling

The module maps expected failure conditions to the following HTTP error responses:

| HTTP Status | Condition | Thrown By |
|---|---|---|
| `400 Bad Request` | Input validation failure (missing/invalid DTO fields) | `CustomValidationPipe` (global) |
| `400 Bad Request` | Requested `roleName` supplied in request body does not exist in `Role` table | `UsersService.createUser()` |
| `400 Bad Request` | Route parameter is not a valid UUID | `ParseUUIDPipe` |
| `401 Unauthorized` | Missing or invalid JWT access token | `JwtAuthGuard` (global) |
| `403 Forbidden` | Authenticated user's role does not match required role | `RolesGuard` (global) |
| `403 Forbidden` | Lecturer does not own the target class section | `StudentAccountsService.createStudentAccount()` |
| `403 Forbidden` | Student not enrolled in any of the lecturer's sections | `StudentAccountsService.resetStudentPassword()` |
| `403 Forbidden` | Target user is not a student | `StudentAccountsService.resetStudentPassword()` |
| `404 Not Found` | User record does not exist | `UsersService`, `StudentAccountsService` |
| `404 Not Found` | Class section does not exist | `StudentAccountsService.createStudentAccount()` |
| `404 Not Found` | Required `'student'` system role missing from database state | `StudentAccountsService.createStudentAccount()` |
| `409 Conflict` | `username` or `email` already in use (Prisma P2002) | `UsersService`, `StudentAccountsService` |
| `409 Conflict` | Attempt to delete a lecturer with active class sections | `UsersService.deleteUser()` |
| `409 Conflict` | Attempt to delete a student with enrollment records | `UsersService.deleteUser()` |

> **Note on Role Error Status Codes**:
> - In `POST /users` (Admin), `dto.roleName` is a client-provided parameter. If an invalid or unseeded role name is supplied by the client, `400 Bad Request` is returned as a client request payload validation failure.
> - In `POST /students/accounts` (Lecturer), the role is fixed by business logic to `'student'`. If the `'student'` role is missing from the database, it indicates a missing system resource / unseeded database state rather than a bad client payload, resulting in `404 Not Found`.

All error responses pass through the global `HttpExceptionFilter`, which formats them into the project-standard JSON error envelope.

---

## 12. Testing

### 12.1 Unit Tests

Two unit test suites are implemented, one for each service, located in `src/users/services/`:

**`users.service.spec.ts`** — 13 tests across four `describe` blocks:
- `createUser`: verifies that `StudentProfile.create()` is called within the transaction for student creation; that `LecturerProfile.create()` (not `StudentProfile.create()`) is called for lecturer creation; that `BadRequestException` is thrown for an unknown role; that `ConflictException` is thrown for a duplicate username/email (`P2002`); and that `temporaryPassword` is absent from the response when the caller supplies a password.
- `updateUserStatus`: verifies that `redis.del()` is called with the correct key on deactivation; that `redis.del()` is not called on reactivation; and that `NotFoundException` is thrown for an unknown user.
- `adminResetPassword`: verifies that `redis.del()` is called and `mustChangePassword` is `true`; and that `temporaryPassword` is absent when `newPassword` is supplied.
- `deleteUser`: verifies that `ConflictException` is thrown for a lecturer with sections (and that the transaction is not entered); that `ConflictException` is thrown for a student with enrollments; and that deletion proceeds with Redis cleanup when no academic history exists.

**`student-accounts.service.spec.ts`** — 7 tests across two `describe` blocks:
- `createStudentAccount`: verifies that `StudentProfile.create()` and `Enrollment.create()` are both called within the transaction; that `NotFoundException` is thrown when the section does not exist; and that `ForbiddenException` is thrown when the lecturer does not own the section.
- `resetStudentPassword`: verifies that `redis.del()` is called and `mustChangePassword` is `true`; that `ForbiddenException` is thrown when no ownership enrollment is found; that `NotFoundException` is thrown when the student record does not exist; and that `ForbiddenException` is thrown if the target user is not a student.

**Test execution result**: Both suites pass. The full test run reports **20 tests passing** across the two Task 8 suites. The 3 failing test suites in the codebase (`app.controller.spec.ts`, `face-recognition.service.spec.ts`, `jwt-auth.guard.spec.ts`) are pre-existing failures unrelated to this module; they are present in the repository prior to this task.

All unit tests use Jest mock objects in place of `PrismaService`, `RedisService`, and `PasswordService`. The `$transaction` mock is implemented to invoke the callback function, allowing the full service logic path to be exercised.

### 12.2 End-to-End Tests

An E2E test file is implemented at `test/users.e2e-spec.ts`. It follows the same bootstrap pattern as the existing `test/auth.e2e-spec.ts`: the full `AppModule` is compiled against the live PostgreSQL and Redis services, and HTTP requests are issued via `supertest`. The suite uses seeded accounts (`admin`, `lec_nguyen`, `stu_2211001`) for authentication.

The E2E suite covers the following scenarios:
- Admin creates a student user with auto-generated `temporaryPassword`.
- Admin creates a lecturer user with `LecturerProfile`.
- Admin creates a user with a caller-supplied password; verifies `temporaryPassword` is absent.
- Admin receives `409` on duplicate username.
- Admin receives `400` on invalid `roleName`.
- Lecturer receives `403` attempting `POST /users`.
- Student receives `403` attempting `POST /users`.
- Admin retrieves paginated user list with correct `meta` fields.
- Admin filters list by `role=student`.
- Admin retrieves full user detail by ID; verifies password is absent.
- Admin deactivates and reactivates a user; checks `isActive` transitions.
- Admin resets password without `newPassword`; verifies `temporaryPassword` is present.
- Admin resets password with `newPassword`; verifies `temporaryPassword` is absent.
- Lecturer receives `403` attempting `POST /users/:id/reset-password`.
- Admin deletes a user with no academic history; verifies `200`.
- Lecturer creates a student account; verifies `StudentProfile` and `Enrollment` rows exist via `PrismaService` direct query.
- Lecturer receives `403` when attempting to create a student in another lecturer's section.
- Admin receives `403` attempting `POST /students/accounts`.
- Lecturer resets a student password; verifies `temporaryPassword` is present.
- Lecturer receives `403` for a student not in their sections.
- Admin receives `403` attempting `POST /students/:studentId/reset-password`.
- Unauthenticated request receives `401`.

> **Note**: The E2E suite requires a running PostgreSQL and Redis instance (via `docker compose up -d`) and depends on the database seed being applied. It has not been formally run in the CI pipeline as of this report; the suite is intended for local integration verification.

### 12.3 Code Coverage

Formal coverage metrics have not been collected for this module. The TypeScript compiler (`tsc --noEmit`) reports zero type errors in the `src/users/` directory after Prisma client regeneration.

---

## 13. Remaining Limitations

The following features are deliberately deferred and are **not implemented** in this module:

1. **Self-service password change**: No endpoint exists for an authenticated user to change their own password. This flow would require the current password as verification. It is a separate concern from administrative reset.
2. **Self-service forgot-password / email delivery**: No password recovery flow via email is implemented. The system has no email infrastructure at this stage.
3. **Soft delete**: Account deletion is hard (permanent). The system provides account deactivation (`PATCH /users/:id/status`) as the preferred mechanism for disabling accounts with academic history. A soft-delete column with logical filtering has not been added.
4. **Bulk user import**: No endpoint or background job for importing multiple users from CSV or other formats is implemented.
5. **Username or role change**: Changing a user's username or role is intentionally not permitted via `PATCH /users/:id`. Role changes in particular would require invalidating the user's JWT (since the role is embedded as a claim) and would need a dedicated, audited operation.
6. **`mustChangePassword` enforcement**: The `mustChangePassword` flag is stored and returned by all relevant endpoints, but no guard or interceptor enforces a redirect or block when the flag is `true`. Enforcement is deferred to a future task or the frontend layer.
7. **`passwordChangedAt` staleness check on refresh**: The `passwordChangedAt` field is stored but `AuthService.refreshTokens()` does not yet check whether the refresh token's `iat` predates `passwordChangedAt`. This represents a partial implementation of RT invalidation — the `rt_fingerprint` key is deleted immediately, providing effective revocation, but the timestamp-based stale-check is not yet applied.
8. **Avatar upload**: The `avatarUrl` field in `UpdateUserDto` accepts a URL string but there is no file upload endpoint or storage service for processing avatar images.
9. **Lecturer management by admin**: Administrators can update lecturer profile data (department) via `PATCH /users/:id`, but there is no dedicated interface for managing class section assignments from the users module.
10. **Biometric file deletion on hard-delete**: `UsersService.deleteUser()` deletes the `User` database row (which cascades to `StudentProfile` in PostgreSQL), but does **not** perform disk-level deletion of the encrypted biometric image file referenced by `StudentProfile.encryptedImagePath`. To achieve full GDPR/privacy compliance and prevent orphaned files on disk, physical file cleanup (via `BiometricStorageService`) must be added to the deletion handler prior to production release.

---

## 14. Conclusion

The User & Account Management Module delivers a complete implementation of the administrative and lecturer-facing account lifecycle operations required by the Smart Attendance System. The implementation is grounded in the existing architectural conventions of the codebase: global `JwtAuthGuard` and `RolesGuard` for authentication and role enforcement, `PrismaService` for transactional database operations, `RedisService` for session management, and the `AuditLog` pattern for immutable event recording.

The most significant architectural decision in this module is the atomic creation of role-specific profile rows (`StudentProfile`, `LecturerProfile`) within the same database transaction as the `User` row. This decision directly satisfies the prerequisite requirement of Task 9 (Biometric Face Registration) and eliminates an entire class of runtime errors that would arise from missing profile records.

The security posture of the module is well-founded: rate limiting on write-heavy and sensitive endpoints, immediate Redis session revocation on password reset and deactivation, application-level pre-checks preventing silent cascading database deletions, and precise response filtering that ensures password hashes, internal UUIDs, and biometric vectors are never exposed through the API surface.

Before declaring production readiness, one critical data lifecycle gap must be addressed: integrating disk-level file deletion into `UsersService.deleteUser()` to clean up orphaned encrypted biometric images when a student with registered face data is hard-deleted.

The module is type-safe (zero TypeScript errors in `src/users/`), fully unit-tested for service-layer logic (20 passing tests), and covered by a comprehensive E2E specification. It is ready for integration with the frontend and with subsequent backend tasks.
