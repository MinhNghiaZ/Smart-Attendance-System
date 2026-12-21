> 🌐 Language: **English** | [Tiếng Việt](../vi/local-data-and-ai-security.md)

# Local Data and AI Service Security Boundary

## Repository Data Policy

`backups/`, `backend/storage/`, `ai-service/data/`, `.npy` embeddings, `.enc` encrypted images, transform matrices (`matrix_*.bin`), and Python bytecode are ignored by Git. Local copies may remain on developer machines for testing, **but must never be treated as fixtures for a fresh clone**. Generate dev database records using `npx prisma db seed` inside `backend/`. Optional personal-photo AI tests skip automatically when local data is absent.

Untracking files only affects *future* snapshots — older Git commits may still retain legacy data. Before making the repository public or granting broader access, audit commit history for real personal data and either publish a clean squashed export or coordinate a history cleanup. Never commit new backups, personal images, embeddings, or secrets.

## Backend–AI Shared Key Setup

1. Create `backend/.env` from `backend/.env.example` (and `ai-service/.env` from `ai-service/.env.example`) if not yet present.
2. From the repository root, run:

   ```sh
   python scripts/setup_ai_service_key.py
   ```

   The script generates a random key (or reuses an existing valid key) and synchronizes it into both `.env` files without printing it. If the two files already contain *different* keys, it exits safely without overwriting either file.
3. Restart `backend` and `ai-service` together after changing the key.

Backend attaches header `X-AI-Service-Key`; the AI service validates it **before** parsing multipart uploads. Never expose this key to the frontend or any `NEXT_PUBLIC_*` variable. The AI service refuses to start if the key is missing or invalid. `GET /health` stays unauthenticated on the internal network for container health checks. Only `POST /api/faces/verify` remains active; legacy register/list/recognize/detect/delete endpoints were removed. The AI service never reads or writes embeddings on disk — all identity data lives in the backend and PostgreSQL.

## Network Isolation Modes

- **Full Docker Compose:** `docker compose up --build -d` — AI publishes **no host port**; backend and AI communicate over the dedicated `inference-net` bridge. *(Note: initial startup still permits outbound model download for `buffalo_l`; it is not an egress-blocked network.)*
- **Hybrid Local Dev:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis ai-service` — AI binds `127.0.0.1:8000` only; backend uses `AI_SERVICE_URL=http://localhost:8000`.
- **Direct Local AI:** `uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000` inside `ai-service/`.
- **Benchmarks:** Calling AI directly requires `AI_SERVICE_API_KEY` exported into the shell environment. Never pass the key via CLI flags or save it in reports.

Docker Compose no longer mounts `ai-service/data`, and `ai-service/.dockerignore` excludes local test images from build contexts.
