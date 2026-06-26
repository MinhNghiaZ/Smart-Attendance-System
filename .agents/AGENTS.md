# Global Rules for Smart Attendance System

This project strictly follows the high-performance architectural principles adapted from the ECC framework. 

## 1. Security-First & Privacy-By-Design
- Never hardcode secrets or API keys.
- All user inputs must be validated at boundaries (schema-based).
- Protect sessions with JWT stored in `HttpOnly`, `SameSite` cookies.
- Prevent XSS, CSRF, and SQL Injections via ORM parameterized queries.
- Raw biometric images must be encrypted using AES-256 and purged periodically.
- Network verification must match IP against Authorized Campus Subnets.
- Enforce Role-Based Access Control (RBAC) at the Edge network layer.

## 2. Test-Driven Development (TDD)
- Write tests before implementation for core verification pipelines.
- Maintain at least 80%+ coverage.
- Never silently swallow errors; log context server-side and show user-friendly messages.

## 3. Immutability & Separation of Concerns
- Always create new objects; never mutate existing ones.
- Adhere to the decoupled monorepo architecture:
  - **Presentation Layer (Next.js)**: Only handles UI, client-side caching (PWA), and edge-side inference (MediaPipe face cropping).
  - **Core Backend (NestJS)**: Stateful orchestrator handling auth, database, geofencing (PostGIS), and queueing (BullMQ/Redis).
  - **AI Inference Layer (FastAPI)**: Stateless, heavy computation service isolated via Docker. Only processes Liveness and Feature Extraction.
- Offload expensive compute to the DB when possible (e.g., `ST_DWithin` for GPS, `<=>` Cosine Distance for pgvector).

## 4. Scalability and Resiliency
- Handle burst traffic via Asynchronous Request Queueing (Redis BullMQ).
- Frontend must downsize and crop images to a 1:1 aspect ratio before transmission to optimize bandwidth.
- Excel reports must be generated strictly client-side (`ExcelJS`) to prevent backend memory spikes.
