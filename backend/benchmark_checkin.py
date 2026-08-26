"""
Backend Check-in End-to-End Benchmark — Smart Attendance System
===============================================================
Đo latency toàn bộ pipeline điểm danh:
  POST /attendance/check-in  →  BullMQ enqueue  →  Worker xử lý  →  Job DONE

Cách đo:
  t_start = gọi POST /attendance/check-in (trả về jobId, 202 ACCEPTED)
  t_end   = poll GET /attendance/jobs/:jobId/status cho đến khi status != 'processing'
  latency = t_end - t_start   ← end-to-end time kể từ khi SV bấm nút

Metrics:
  - Enqueue latency (POST /check-in response time)
  - E2E latency (từ submit đến job DONE)
  - BullMQ processing time (E2E - enqueue)
  - Throughput (completions/s)
  - Error rate, final status distribution

Yêu cầu: pip install httpx (đã cài trong venv)

Session cần: ONGOING + tất cả validations = false (không cần ảnh/GPS/network)
Usage:
  python benchmark_checkin.py
  python benchmark_checkin.py --rounds 30 --concurrency 1
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

try:
    import httpx
except ImportError:
    print("ERROR: pip install httpx", file=sys.stderr)
    sys.exit(1)

# ──────────────────────────────────────────────────────────────
# Config — chỉnh nếu cần
# ──────────────────────────────────────────────────────────────
BACKEND_URL   = "http://localhost:3001"
SESSION_ID    = "01a00de4-450f-7790-96a1-7bac22ba4c24"  # ONGOING, all validations=false

# Seed accounts: bench_stu_01..05 (password = SeedPass@2025)
STUDENTS = [
    {"username": "bench_stu_01", "password": "SeedPass@2025"},
    {"username": "bench_stu_02", "password": "SeedPass@2025"},
    {"username": "bench_stu_03", "password": "SeedPass@2025"},
    {"username": "bench_stu_04", "password": "SeedPass@2025"},
    {"username": "bench_stu_05", "password": "SeedPass@2025"},
]

POLL_INTERVAL_S   = 0.3    # poll mỗi 300ms (nhanh hơn frontend 1.5s để benchmark chính xác)
POLL_TIMEOUT_S    = 60.0   # timeout nếu job không xong sau 60s
HTTP_TIMEOUT      = 30.0

# ──────────────────────────────────────────────────────────────
# Data structures
# ──────────────────────────────────────────────────────────────
@dataclass
class CheckInResult:
    round_idx: int
    username: str
    enqueue_ms: float        # POST /check-in latency
    e2e_ms: float            # POST → job DONE latency
    processing_ms: float     # e2e - enqueue (BullMQ worker time)
    final_status: str        # 'present' | 'absent' | 'failed' | 'timeout'
    job_id: str | None = None
    error: str | None = None

@dataclass
class BenchmarkStats:
    label: str
    samples: list[float]
    errors: int = 0
    status_dist: dict[str, int] = field(default_factory=dict)

    @property
    def n(self) -> int: return len(self.samples)
    @property
    def mean(self) -> float: return statistics.mean(self.samples) if self.samples else 0
    @property
    def stddev(self) -> float: return statistics.pstdev(self.samples) if len(self.samples) > 1 else 0
    @property
    def min(self) -> float: return min(self.samples) if self.samples else 0
    @property
    def max(self) -> float: return max(self.samples) if self.samples else 0
    def pct(self, p: float) -> float:
        if not self.samples: return 0
        sl = sorted(self.samples)
        return sl[min(int(len(sl) * p / 100), len(sl) - 1)]

# ──────────────────────────────────────────────────────────────
# Auth
# ──────────────────────────────────────────────────────────────
def login(username: str, password: str, client: httpx.Client) -> str:
    """Login và lấy access_token từ cookie."""
    r = client.post(
        f"{BACKEND_URL}/auth/login",
        json={"username": username, "password": password},
        timeout=HTTP_TIMEOUT,
    )
    if r.status_code != 200:
        raise RuntimeError(f"Login failed for {username}: HTTP {r.status_code} — {r.text[:200]}")
    # Token trong HttpOnly cookie, httpx.Client tự lưu cookie jar
    # Kiểm tra body để xác nhận
    body = r.json()
    print(f"  [auth] {username} logged in — role={body.get('role', '?')}")
    return username

# ──────────────────────────────────────────────────────────────
# Single check-in
# ──────────────────────────────────────────────────────────────
def run_single_checkin(
    client: httpx.Client,
    session_id: str,
    username: str,
    round_idx: int,
) -> CheckInResult:
    """Chạy 1 chu kỳ: POST check-in → poll đến DONE."""

    # ── 1. Submit check-in ────────────────────────────────────
    t0 = time.perf_counter()
    try:
        r = client.post(
            f"{BACKEND_URL}/attendance/check-in",
            json={
                "sessionId": session_id,
                "checkInMethod": "SELF_CHECKIN",
            },
            timeout=HTTP_TIMEOUT,
        )
    except Exception as exc:
        elapsed = (time.perf_counter() - t0) * 1000
        return CheckInResult(round_idx=round_idx, username=username,
                             enqueue_ms=elapsed, e2e_ms=elapsed, processing_ms=0,
                             final_status="error", error=str(exc))

    enqueue_ms = (time.perf_counter() - t0) * 1000

    if r.status_code not in (200, 202):
        return CheckInResult(round_idx=round_idx, username=username,
                             enqueue_ms=enqueue_ms, e2e_ms=enqueue_ms, processing_ms=0,
                             final_status="error",
                             error=f"HTTP {r.status_code}: {r.text[:300]}")

    body = r.json()
    job_id = body.get("jobId")
    if not job_id:
        return CheckInResult(round_idx=round_idx, username=username,
                             enqueue_ms=enqueue_ms, e2e_ms=enqueue_ms, processing_ms=0,
                             final_status="error", error="No jobId in response")

    # ── 2. Poll đến DONE ──────────────────────────────────────
    deadline = time.perf_counter() + POLL_TIMEOUT_S
    final_status = "timeout"

    while time.perf_counter() < deadline:
        time.sleep(POLL_INTERVAL_S)
        try:
            pr = client.get(
                f"{BACKEND_URL}/attendance/jobs/{job_id}/status",
                timeout=HTTP_TIMEOUT,
            )
            if pr.status_code == 200:
                ps = pr.json()
                st = ps.get("status", "processing")
                if st != "processing":
                    final_status = st  # 'present' | 'absent' | 'failed'
                    break
        except Exception:
            pass

    e2e_ms = (time.perf_counter() - t0) * 1000
    processing_ms = e2e_ms - enqueue_ms

    return CheckInResult(
        round_idx=round_idx, username=username,
        enqueue_ms=enqueue_ms, e2e_ms=e2e_ms, processing_ms=processing_ms,
        final_status=final_status, job_id=job_id,
    )

# ──────────────────────────────────────────────────────────────
# Benchmark runner
# ──────────────────────────────────────────────────────────────
def run_benchmark(
    rounds: int,
    concurrency: int,
    warmup: int,
    session_id: str,
) -> list[CheckInResult]:
    # Mỗi student dùng client riêng để giữ cookie session độc lập
    clients: list[tuple[httpx.Client, str]] = []
    for i, s in enumerate(STUDENTS[:max(concurrency, 1)]):
        client = httpx.Client(timeout=HTTP_TIMEOUT)
        try:
            login(s["username"], s["password"], client)
            clients.append((client, s["username"]))
        except Exception as exc:
            print(f"  [warn] Login failed for {s['username']}: {exc}")

    if not clients:
        print("ERROR: No student could login.", file=sys.stderr)
        sys.exit(1)

    # Warmup
    if warmup > 0:
        print(f"\n  Warmup {warmup} rounds ...", flush=True)
        for i in range(warmup):
            cl, uname = clients[i % len(clients)]
            run_single_checkin(cl, session_id, uname, -1)
        print("  Warmup done.")

    results: list[CheckInResult] = []

    if concurrency <= 1:
        # Sequential
        for i in range(rounds):
            cl, uname = clients[i % len(clients)]
            r = run_single_checkin(cl, session_id, uname, i)
            results.append(r)
            status_icon = "✓" if r.final_status in ("present", "absent") else "✗"
            print(f"  {status_icon} [{i+1:>3}/{rounds}] E2E={r.e2e_ms:>7.0f}ms "
                  f"(enqueue={r.enqueue_ms:.0f}ms + worker={r.processing_ms:.0f}ms) "
                  f"status={r.final_status}", flush=True)
    else:
        import threading
        lock = threading.Lock()
        counter = [0]

        def worker(idx: int):
            cl, uname = clients[idx % len(clients)]
            r = run_single_checkin(cl, session_id, uname, idx)
            with lock:
                results.append(r)
                counter[0] += 1
                pct = counter[0] / rounds * 100
                print(f"  [{counter[0]:>3}/{rounds}] {pct:5.1f}% E2E={r.e2e_ms:.0f}ms status={r.final_status}", flush=True)

        threads = []
        for i in range(rounds):
            t = threading.Thread(target=worker, args=(i,), daemon=True)
            t.start()
            threads.append(t)
            if len(threads) >= concurrency:
                threads[0].join()
                threads.pop(0)
        for t in threads:
            t.join()

    for c, _ in clients:
        c.close()

    return results

# ──────────────────────────────────────────────────────────────
# Stats & Report
# ──────────────────────────────────────────────────────────────
def compute_stats(results: list[CheckInResult]) -> dict[str, BenchmarkStats]:
    successful = [r for r in results if r.final_status in ("present", "absent")]
    status_dist: dict[str, int] = {}
    for r in results:
        status_dist[r.final_status] = status_dist.get(r.final_status, 0) + 1

    e2e   = BenchmarkStats("E2E Latency", [r.e2e_ms for r in successful],
                           errors=len(results)-len(successful), status_dist=status_dist)
    enq   = BenchmarkStats("Enqueue Latency", [r.enqueue_ms for r in results])
    proc  = BenchmarkStats("Worker Processing", [r.processing_ms for r in successful])

    return {"e2e": e2e, "enqueue": enq, "processing": proc}

def ascii_histogram(samples: list[float], bins: int = 10, width: int = 38) -> str:
    if not samples: return ""
    lo, hi = min(samples), max(samples)
    if lo == hi: return f"  All: {lo:.0f} ms\n"
    bsize = (hi - lo) / bins
    counts = [0] * bins
    for v in samples:
        counts[min(int((v-lo)/bsize), bins-1)] += 1
    mc = max(counts) or 1
    lines = []
    for i, c in enumerate(counts):
        blo, bhi = lo + i*bsize, lo + (i+1)*bsize
        bar = "█" * int(c/mc*width)
        lines.append(f"  {blo:7.0f}–{bhi:7.0f}ms │{bar:<{width}}│ n={c}")
    return "\n".join(lines)

def format_markdown(results: list[CheckInResult], stats: dict[str, BenchmarkStats], meta: dict) -> str:
    e2e, enq, proc = stats["e2e"], stats["enqueue"], stats["processing"]
    lines = [
        "# Backend Check-in End-to-End Benchmark Report",
        "",
        "| Thông số | Giá trị |",
        "|----------|---------|",
        f"| Thời gian | {meta['timestamp']} |",
        f"| Backend | `{meta['backend_url']}` (NestJS 11) |",
        f"| Session | `{meta['session_id']}` (ONGOING, all validations=false) |",
        f"| Queue | BullMQ → Redis → AttendanceProcessor |",
        f"| AI Service | `http://localhost:8000` (InsightFace, FAS disabled for this session) |",
        f"| Số rounds | {meta['rounds']} requests |",
        f"| Concurrency | {meta['concurrency']} ({'sequential' if meta['concurrency']==1 else 'parallel'}) |",
        f"| Poll interval | {meta['poll_interval_ms']} ms |",
        "",
        "---",
        "",
        "## Kết Quả Tổng Hợp",
        "",
        "| Metric | Enqueue (POST) | E2E (submit→DONE) | Worker Only |",
        "|--------|---------------|-------------------|-------------|",
        f"| **p50** | {enq.pct(50):.0f} ms | **{e2e.pct(50):.0f} ms** | {proc.pct(50):.0f} ms |",
        f"| **p90** | {enq.pct(90):.0f} ms | **{e2e.pct(90):.0f} ms** | {proc.pct(90):.0f} ms |",
        f"| **p95** | {enq.pct(95):.0f} ms | **{e2e.pct(95):.0f} ms** | {proc.pct(95):.0f} ms |",
        f"| **p99** | {enq.pct(99):.0f} ms | **{e2e.pct(99):.0f} ms** | {proc.pct(99):.0f} ms |",
        f"| Mean | {enq.mean:.0f} ms | {e2e.mean:.0f} ms | {proc.mean:.0f} ms |",
        f"| Min | {enq.min:.0f} ms | {e2e.min:.0f} ms | {proc.min:.0f} ms |",
        f"| Max | {enq.max:.0f} ms | {e2e.max:.0f} ms | {proc.max:.0f} ms |",
        f"| Std Dev | {enq.stddev:.0f} ms | {e2e.stddev:.0f} ms | {proc.stddev:.0f} ms |",
        "",
        "### Kết quả check-in",
        "",
        "| Status | Count | % |",
        "|--------|-------|---|",
    ]
    total = len(results)
    for st, cnt in sorted(e2e.status_dist.items(), key=lambda x: -x[1]):
        lines.append(f"| `{st}` | {cnt} | {cnt/total*100:.1f}% |")

    lines += [
        "",
        f"**Success rate:** {(e2e.n / total * 100):.1f}% ({e2e.n}/{total} jobs completed)  ",
        f"**Errors/Timeouts:** {e2e.errors}  ",
        "",
        "---",
        "",
        "## Pipeline Breakdown",
        "",
        "```",
        "SV bấm Check-in",
        "    │",
        f"    ├── POST /attendance/check-in → 202 ACCEPTED   [{enq.pct(50):.0f} ms p50]",
        "    │       │ NestJS validates JWT + DTO",
        "    │       │ Enqueue job vào BullMQ (Redis)",
        "    │       └── Return { jobId }",
        "    │",
        f"    ├── BullMQ Worker (AttendanceProcessor)         [{proc.pct(50):.0f} ms p50]",
        "    │       │ Validate session status & time window",
        "    │       │ (face_validation=off → skip AI service)",
        "    │       │ (gps_validation=off → skip PostGIS)",
        "    │       │ (network_validation=off → skip IP check)",
        "    │       │ Write attendance record to PostgreSQL",
        "    │       └── Publish result to Redis pub/sub (SSE)",
        "    │",
        f"    └── DONE (job completed)                        [{e2e.pct(50):.0f} ms E2E p50]",
        "```",
        "",
        "## E2E Latency Histogram",
        "",
        "```",
        ascii_histogram(e2e.samples),
        "```",
        "",
        "## Worker Processing Histogram",
        "",
        "```",
        ascii_histogram(proc.samples),
        "```",
        "",
        "---",
        "",
        "> **Ghi chú:** Session này có face/GPS/network validation = false.",
        "> Đây là latency của pipeline BullMQ + DB write thuần túy, không có AI inference.",
        "> Với face_validation=true, E2E sẽ cộng thêm ~1.1–1.5s (AI service /verify p50–p95).",
        "",
    ]
    return "\n".join(lines)

# ──────────────────────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(description="Backend Check-in E2E Benchmark")
    parser.add_argument("--backend-url", default=BACKEND_URL)
    parser.add_argument("--session-id", default=SESSION_ID)
    parser.add_argument("--rounds", type=int, default=30)
    parser.add_argument("--concurrency", type=int, default=1)
    parser.add_argument("--warmup", type=int, default=3)
    parser.add_argument("--output-dir", default=".")
    args = parser.parse_args()

    global BACKEND_URL
    BACKEND_URL = args.backend_url

    print(f"\n{'='*65}")
    print(f"  Backend Check-in E2E Benchmark  |  {datetime.now().strftime('%H:%M:%S')}")
    print(f"  Backend: {args.backend_url}")
    print(f"  Session: {args.session_id}")
    print(f"  Rounds: {args.rounds}  |  Concurrency: {args.concurrency}  |  Warmup: {args.warmup}")
    print(f"{'='*65}\n")

    # Health check
    try:
        r = httpx.get(f"{args.backend_url}/health", timeout=5)
        print(f"Backend health: HTTP {r.status_code}")
    except Exception as e:
        print(f"WARNING: Cannot reach backend — {e}")

    print("\n[1/2] Logging in students ...")
    print("\n[2/2] Running benchmark ...")
    results = run_benchmark(args.rounds, args.concurrency, args.warmup, args.session_id)

    stats = compute_stats(results)
    e2e, enq, proc = stats["e2e"], stats["enqueue"], stats["processing"]

    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    meta = {
        "timestamp": timestamp,
        "backend_url": args.backend_url,
        "session_id": args.session_id,
        "rounds": args.rounds,
        "concurrency": args.concurrency,
        "warmup": args.warmup,
        "poll_interval_ms": int(POLL_INTERVAL_S * 1000),
    }

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    # JSON
    json_path = output_dir / "benchmark_checkin_report.json"
    json_path.write_text(json.dumps({
        "meta": meta,
        "e2e_ms": {"mean": e2e.mean, "p50": e2e.pct(50), "p90": e2e.pct(90),
                   "p95": e2e.pct(95), "p99": e2e.pct(99), "min": e2e.min,
                   "max": e2e.max, "stddev": e2e.stddev},
        "enqueue_ms": {"mean": enq.mean, "p50": enq.pct(50), "p95": enq.pct(95)},
        "processing_ms": {"mean": proc.mean, "p50": proc.pct(50), "p95": proc.pct(95)},
        "total": len(results), "successful": e2e.n, "errors": e2e.errors,
        "status_distribution": e2e.status_dist,
    }, indent=2, ensure_ascii=False), encoding="utf-8")

    # Markdown
    md_path = output_dir / "benchmark_checkin_report.md"
    md_path.write_text(format_markdown(results, stats, meta), encoding="utf-8")

    # Console summary
    print(f"\n{'='*65}")
    print(f"  KET QUA BENCHMARK")
    print(f"{'='*65}")
    print(f"  {'Metric':<25} {'Enqueue':>10} {'E2E':>12} {'Worker':>12}")
    print(f"  {'-'*60}")
    for label, p in [("p50 (median)", 50), ("p90", 90), ("p95", 95), ("p99", 99)]:
        print(f"  {label:<25} {enq.pct(p):>9.0f}ms {e2e.pct(p):>11.0f}ms {proc.pct(p):>11.0f}ms")
    print(f"  {'Mean':<25} {enq.mean:>9.0f}ms {e2e.mean:>11.0f}ms {proc.mean:>11.0f}ms")
    print(f"  {'-'*60}")
    print(f"  Success: {e2e.n}/{len(results)}  Errors: {e2e.errors}  Status: {e2e.status_dist}")
    print(f"{'='*65}")
    print(f"\nReports: {output_dir.resolve()}")
    print(f"  JSON: {json_path.name}")
    print(f"  MD:   {md_path.name}")

if __name__ == "__main__":
    main()
