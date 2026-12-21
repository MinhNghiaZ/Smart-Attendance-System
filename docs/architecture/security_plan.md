> 🌐 Language: **English** | [Tiếng Việt](../vi/security_plan.md)

# Security Plan & Threat Model

This document summarizes the **implemented security controls** in Smart Attendance System v1.0, known residual risks, and the Phase-2 hardening backlog. For AI network isolation and git-history hygiene, see [`local-data-and-ai-security.md`](local-data-and-ai-security.md).

---

## 1. Implemented Security Controls

| Layer | Control | Implementation | Status |
| --- | --- | --- | --- |
| **Authentication** | `HttpOnly` JWT cookies (`access_token`, `refresh_token`) + refresh rotation + Redis revocation blacklist | `backend/src/auth/` | ✅ Implemented |
| **MFA & Federation** | Optional Email OTP 2FA (`ENABLE_2FA`) + Google OAuth verification | `backend/src/auth/auth.controller.ts` | ✅ Implemented |
| **Authorization (RBAC)** | Global `JwtAuthGuard` + `RolesGuard` (default-deny except `@Public()`) | `backend/src/app.module.ts` | ✅ Implemented |
| **Edge Route Guard** | Next.js 16 proxy guarding `/admin`, `/lecturer`, `/student` prefixes | `frontend/src/proxy.ts` | ✅ Implemented |
| **Rate Limiting** | Global `ThrottlerGuard` (`100/60s`), login/google (`5/60s`), check-in/biometrics (`10/60s`) | `app.module.ts`, controllers | ✅ Implemented |
| **Input & Upload Safety** | `CustomValidationPipe` (`whitelist: true`, `transform: true`), 5 MB Multer memory limit, JPEG/PNG/WebP magic-byte check | `backend/src/common/pipes/`, `biometrics/` | ✅ Implemented |
| **IDOR Protection** | Student ID strictly from JWT `req.user.sub`; ownership/enrollment checks on biometric & attendance image reads | `biometrics.controller.ts`, `attendance.controller.ts` | ✅ Implemented |
| **AI Service Boundary** | Dedicated `inference-net` (no host port in prod) + `X-AI-Service-Key` verified **before** multipart parsing; stateless | `docker-compose.yml`, `ai-service/main.py` | ✅ Implemented |
| **Biometric Encryption** | `AES-256-GCM` encryption at rest for reference & check-in photos (`BIOMETRIC_ENCRYPTION_KEY`) + rollback on DB error | `biometric-storage.service.ts`, `attendance-storage.service.ts` | ✅ Implemented |
| **Template Protection** | Secret `512×512` orthogonal transform (`matrix_v1.bin`) applied before pgvector storage/comparison | `backend/src/common/crypto/orthogonal-transform.service.ts` | ✅ Implemented *(global v1)* |
| **Privacy & Retention** | Closed-semester encrypted check-in photo purge (`AttendanceImageCleanupJob`, Sun 03:00 VN) | `backend/src/jobs/tasks/attendance-image-cleanup.job.ts` | ✅ Implemented |
| **Network Anti-Fraud** | Strict Layer-1 CIDR check (`allowed_network`, `ipaddr.js`, Redis cache) | `backend/src/network/` | ✅ Implemented |
| **Geolocation Privacy** | Server-only PostGIS `ST_DWithin`; room coordinates & radius are never sent to clients | `backend/src/geofencing/` | ✅ Implemented |
| **Spoof & Camera Defense** | `MiniFASNetV2.onnx` (`th=0.45`, `2.7×` crop) + MobileNetV2 mask (`th=0.95`) + `VirtualCameraGuard` blacklist | `ai-service/app/`, `frontend/` | ✅ Implemented |
| **HTTP Security Headers** | Helmet on NestJS; `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` on Next.js | `backend/src/main.ts`, `frontend/next.config.ts` | ✅ Implemented |
| **Audit Trail** | Structured JSONB audit logging for logins, overrides, config changes, biometric ops, and cleanup jobs | `backend/src/audit-logs/` | ✅ Implemented |
| **No Raw Leaks** | `HttpExceptionFilter` hides stack traces on 5xx and normalizes bilingual `ErrorCode` responses | `backend/src/common/filters/` | ✅ Implemented |
| **Startup Validation** | Fails fast if JWT secrets (<32 chars), encryption key (not 64 hex), or AI key (<32 chars) are invalid | `backend/src/config/env.validation.ts` | ✅ Implemented |

## 2. Residual Risks & Honest Limitations

| Severity | Risk | Current Mitigation | Phase-2 Action ([`ROADMAP.md`](../ROADMAP.md)) |
| --- | --- | --- | --- |
| **High** | Base `docker-compose.yml` publishes host ports `3001`, `5432`, `6379` | Documented firewall guidance | Add `docker-compose.prod.yml` closing internal host ports |
| **High** | Direct requests bypassing Nginx could spoof `CF-Connecting-IP` / `X-Forwarded-For` | Cloudflare + Nginx deployment runbook | Restrict header trust to configured proxy CIDRs in `getClientIp()` + bind FE to `127.0.0.1` |
| **Medium** | Global `matrix_v1.bin` lacks per-user revocation & ISO/IEC 24745 unlinkability | Protected at rest on volume outside DB | Upgrade to per-user 3-layer HKDF-SHA256 FWHT (`matrix_version = 2`) |
| **Medium** | Android Mock GPS apps / browser geolocation spoofing | Layer 1 IP + Layer 3 Face remain strict; GPS is logged for audit | Native wrapper or campus Wi-Fi/BLE positioning if high-assurance rooms require it |
| **Medium** | Renamed virtual cameras & real-time deepfakes | `MiniFASNetV2` checks texture/moire artifacts | Optional challenge-response liveness + formal ISO/IEC 30107-3 evaluation |
| **Medium** | External CDN dependency for MediaPipe BlazeFace + no strict CSP yet | Next.js baseline security headers | Self-host WASM/model under `frontend/public/` and enforce CSP |
| **Low** | Legacy test artifacts may exist in older git commits | `.gitignore` blocks future leaks; archived docs & demo seed redacted | Audit git history before public release |

## 3. Compliance Note

Biometric collection and retention practices should be reviewed by EIU legal/IT governance against **Vietnam Decree 13/2023/ND-CP** (personal & sensitive biometric data protection) before university-wide rollout. Ensure explicit student consent prompts, defined retention windows (`CRON_IMAGE_RETENTION_GRACE_DAYS`), and documented admin erasure workflows (`DELETE /biometrics/:studentId`).
