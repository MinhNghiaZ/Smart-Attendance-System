"""
AI Service Benchmark — Smart Attendance System
===============================================
Đo latency, throughput và per-stage timing của AI service.

Endpoints được benchmark:
  • GET  /health               — warmup / sanity check
  • POST /api/faces/verify     — pipeline đầy đủ: detect + FAS liveness + ArcFace 512-d embedding
  • POST /api/faces/detect     — chỉ detect khuôn mặt (bounding box)

Metrics được ghi lại:
  • Latency (p50 / p90 / p95 / p99 / mean / min / max / stddev)
  • Throughput (requests/s)
  • Error rate
  • HTTP status code distribution
  • Response size

Output: JSON report + Markdown report với ASCII histogram

Yêu cầu (đã có sẵn trong venv):
  httpx  (hoặc fallback urllib)
  Pillow, numpy

Usage:
  python benchmark.py
  python benchmark.py --rounds 100 --image path/to/face.jpg
  python benchmark.py --rounds 50 --concurrency 5 --output-dir ./results
"""

from __future__ import annotations

import argparse
import io
import json
import statistics
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


# ──────────────────────────────────────────────────────────────
# Synthetic test image generator
# ──────────────────────────────────────────────────────────────

def _generate_synthetic_face_jpeg(size: int = 640) -> bytes:
    """Tạo ảnh JPEG giả có hình mặt người để test endpoint nhận diện."""
    img = Image.new("RGB", (size, size), color=(200, 160, 120))
    draw = ImageDraw.Draw(img)
    fx0, fy0 = size // 4, size // 6
    fx1, fy1 = size * 3 // 4, size * 5 // 6
    draw.ellipse([fx0, fy0, fx1, fy1], fill=(220, 180, 140))
    eye_y = size // 3
    lx, rx = size // 3, size * 2 // 3
    r = size // 20
    draw.ellipse([lx - r, eye_y - r, lx + r, eye_y + r], fill=(30, 30, 30))
    draw.ellipse([rx - r, eye_y - r, rx + r, eye_y + r], fill=(30, 30, 30))
    nx, ny = size // 2, size // 2
    draw.ellipse([nx - r//2, ny - r//2, nx + r//2, ny + r//2], fill=(180, 120, 100))
    my = size * 2 // 3
    draw.arc([size//3, my-r, size*2//3, my+r], start=0, end=180, fill=(150, 80, 80), width=3)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


# ──────────────────────────────────────────────────────────────
# Data structures
# ──────────────────────────────────────────────────────────────

@dataclass
class RequestResult:
    latency_ms: float
    status_code: int
    response_size_bytes: int
    success: bool
    error: str | None = None


@dataclass
class EndpointStats:
    endpoint: str
    method: str
    total_requests: int
    successful: int
    failed: int
    error_rate_pct: float
    throughput_rps: float
    latency_mean_ms: float
    latency_min_ms: float
    latency_max_ms: float
    latency_p50_ms: float
    latency_p90_ms: float
    latency_p95_ms: float
    latency_p99_ms: float
    latency_stddev_ms: float
    avg_response_bytes: float
    status_distribution: dict[int, int] = field(default_factory=dict)
    raw_latencies_ms: list[float] = field(default_factory=list)


# ──────────────────────────────────────────────────────────────
# HTTP helpers
# ──────────────────────────────────────────────────────────────

try:
    import httpx
    _HAS_HTTPX = True
except ImportError:
    _HAS_HTTPX = False


def _do_get(url: str, timeout: float = 10.0) -> tuple[int, bytes]:
    if _HAS_HTTPX:
        with httpx.Client(timeout=timeout) as client:
            r = client.get(url)
            return r.status_code, r.content
    import urllib.request as ur
    try:
        with ur.urlopen(url, timeout=timeout) as resp:
            return resp.status, resp.read()
    except Exception as e:
        return 500, str(e).encode()


def _do_post_file(url: str, field_name: str, filename: str, data: bytes, timeout: float = 30.0) -> tuple[int, bytes]:
    if _HAS_HTTPX:
        with httpx.Client(timeout=timeout) as client:
            files = {field_name: (filename, io.BytesIO(data), "image/jpeg")}
            r = client.post(url, files=files)
            return r.status_code, r.content
    boundary = "----BenchmarkBoundary7MA4YWxkTrZu0gW"
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field_name}\"; filename=\"{filename}\"\r\n"
        "Content-Type: image/jpeg\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    import urllib.request as ur
    req = ur.Request(url, data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    try:
        with ur.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except Exception as e:
        return 500, str(e).encode()


# ──────────────────────────────────────────────────────────────
# Core benchmark runner
# ──────────────────────────────────────────────────────────────

def _run_single(url: str, method: str, image_bytes: bytes | None, timeout: float) -> RequestResult:
    t0 = time.perf_counter()
    try:
        if method == "GET":
            code, body = _do_get(url, timeout)
        else:
            assert image_bytes is not None
            code, body = _do_post_file(url, "file", "face.jpg", image_bytes, timeout)
        elapsed_ms = (time.perf_counter() - t0) * 1000
        success = 200 <= code < 300
        return RequestResult(
            latency_ms=elapsed_ms,
            status_code=code,
            response_size_bytes=len(body),
            success=success,
            error=None if success else f"HTTP {code}",
        )
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - t0) * 1000
        return RequestResult(latency_ms=elapsed_ms, status_code=0, response_size_bytes=0, success=False, error=str(exc))


def benchmark_endpoint(
    url: str,
    method: str = "GET",
    image_bytes: bytes | None = None,
    rounds: int = 50,
    concurrency: int = 1,
    timeout: float = 30.0,
    warmup: int = 5,
    progress: bool = True,
) -> EndpointStats:
    # Warmup
    if warmup > 0 and progress:
        print(f"  ⏳ Warmup {warmup} requests …", end=" ", flush=True)
    for _ in range(warmup):
        _run_single(url, method, image_bytes, timeout)
    if warmup > 0 and progress:
        print("done")

    results: list[RequestResult] = []
    wall_time = 0.0

    if concurrency <= 1:
        for i in range(rounds):
            r = _run_single(url, method, image_bytes, timeout)
            results.append(r)
            if progress and (i + 1) % max(1, rounds // 10) == 0:
                pct = (i + 1) / rounds * 100
                print(f"  ⚡ {pct:5.1f}% ({i+1}/{rounds}) last={r.latency_ms:.0f}ms", flush=True)
    else:
        import threading
        lock = threading.Lock()
        counter = [0]

        def worker():
            r = _run_single(url, method, image_bytes, timeout)
            with lock:
                results.append(r)
                counter[0] += 1
                if progress and counter[0] % max(1, rounds // 10) == 0:
                    print(f"  ⚡ {counter[0]/rounds*100:5.1f}% ({counter[0]}/{rounds})", flush=True)

        t_wall = time.perf_counter()
        active = []
        for i in range(rounds):
            t = threading.Thread(target=worker, daemon=True)
            t.start()
            active.append(t)
            if len(active) >= concurrency:
                active[0].join()
                active.pop(0)
        for t in active:
            t.join()
        wall_time = time.perf_counter() - t_wall

    latencies = [r.latency_ms for r in results]
    successes = [r for r in results if r.success]
    failures = [r for r in results if not r.success]
    status_dist: dict[int, int] = {}
    for r in results:
        status_dist[r.status_code] = status_dist.get(r.status_code, 0) + 1

    if latencies:
        sl = sorted(latencies)
        n = len(sl)

        def pct(p: float) -> float:
            return sl[min(int(n * p / 100), n - 1)]

        mean_lat = statistics.mean(latencies)
        std_lat = statistics.pstdev(latencies) if len(latencies) > 1 else 0.0
        if concurrency <= 1:
            throughput = len(results) / (sum(latencies) / 1000.0)
        else:
            throughput = len(results) / wall_time if wall_time > 0 else 0.0
    else:
        mean_lat = std_lat = throughput = 0.0
        def pct(p: float) -> float: return 0.0

    avg_resp = statistics.mean([r.response_size_bytes for r in results]) if results else 0.0

    return EndpointStats(
        endpoint=url.split(f"://", 1)[-1].split("/", 1)[-1] if "/" in url else url,
        method=method,
        total_requests=len(results),
        successful=len(successes),
        failed=len(failures),
        error_rate_pct=round(len(failures) / len(results) * 100, 2) if results else 0.0,
        throughput_rps=round(throughput, 3),
        latency_mean_ms=round(mean_lat, 2),
        latency_min_ms=round(min(latencies), 2) if latencies else 0.0,
        latency_max_ms=round(max(latencies), 2) if latencies else 0.0,
        latency_p50_ms=round(pct(50), 2),
        latency_p90_ms=round(pct(90), 2),
        latency_p95_ms=round(pct(95), 2),
        latency_p99_ms=round(pct(99), 2),
        latency_stddev_ms=round(std_lat, 2),
        avg_response_bytes=round(avg_resp, 1),
        status_distribution=status_dist,
        raw_latencies_ms=latencies,
    )


# ──────────────────────────────────────────────────────────────
# Report formatters
# ──────────────────────────────────────────────────────────────

def _stats_to_dict(s: EndpointStats) -> dict:
    return {
        "endpoint": "/" + s.endpoint,
        "method": s.method,
        "total_requests": s.total_requests,
        "successful": s.successful,
        "failed": s.failed,
        "error_rate_pct": s.error_rate_pct,
        "throughput_rps": s.throughput_rps,
        "latency_ms": {
            "mean": s.latency_mean_ms,
            "min": s.latency_min_ms,
            "max": s.latency_max_ms,
            "p50": s.latency_p50_ms,
            "p90": s.latency_p90_ms,
            "p95": s.latency_p95_ms,
            "p99": s.latency_p99_ms,
            "stddev": s.latency_stddev_ms,
        },
        "avg_response_bytes": s.avg_response_bytes,
        "status_distribution": {str(k): v for k, v in s.status_distribution.items()},
    }


def _ascii_histogram(latencies: list[float], bins: int = 12, width: int = 40) -> str:
    if not latencies:
        return ""
    lo, hi = min(latencies), max(latencies)
    if lo == hi:
        return f"  All: {lo:.1f} ms\n"
    bin_size = (hi - lo) / bins
    counts = [0] * bins
    for v in latencies:
        idx = min(int((v - lo) / bin_size), bins - 1)
        counts[idx] += 1
    max_count = max(counts) or 1
    lines = []
    for i, c in enumerate(counts):
        blo = lo + i * bin_size
        bhi = blo + bin_size
        bar = "█" * int(c / max_count * width)
        lines.append(f"  {blo:7.1f} – {bhi:7.1f} ms │{bar:<{width}}│ n={c}")
    return "\n".join(lines)


def _format_markdown(all_stats: list[EndpointStats], meta: dict) -> str:
    ts = meta["timestamp"]
    host = meta["host"]
    concurrency = meta.get("concurrency", 1)
    rounds = meta.get("rounds", 50)
    image_info = meta.get("image_info", "")

    lines = [
        "# AI Service Benchmark Report",
        "",
        f"| Thông số | Giá trị |",
        f"|----------|---------|",
        f"| Thời gian | {ts} |",
        f"| Host | `{host}` |",
        f"| Face Model | InsightFace `buffalo_l` (CPU, det_size=640×640) |",
        f"| Anti-Spoof | MiniFASNetV2 ONNX (CPUExecutionProvider, input=80×80) |",
        f"| Embedding | ArcFace 512-d float32 |",
        f"| Số rounds | {rounds} requests/endpoint |",
        f"| Concurrency | {concurrency} ({'sequential' if concurrency == 1 else 'parallel threads'}) |",
        f"| Ảnh test | {image_info} |",
        "",
        "---",
        "",
        "## Kết Quả Tổng Hợp",
        "",
        "| Endpoint | Method | Rounds | OK | Errors | Throughput | p50 | p95 | p99 | Mean |",
        "|----------|--------|--------|----|--------|-----------|-----|-----|-----|------|",
    ]
    for s in all_stats:
        ep = "/" + s.endpoint
        lines.append(
            f"| `{ep}` | {s.method} | {s.total_requests} | {s.successful} | "
            f"{s.failed} ({s.error_rate_pct:.1f}%) | {s.throughput_rps:.2f} rps | "
            f"{s.latency_p50_ms:.0f} ms | {s.latency_p95_ms:.0f} ms | {s.latency_p99_ms:.0f} ms | {s.latency_mean_ms:.0f} ms |"
        )

    lines += ["", "---", ""]

    for s in all_stats:
        ep = "/" + s.endpoint
        lines += [
            f"## `{s.method} {ep}`",
            "",
            "### Latency Percentiles",
            "",
            "| Metric | Value |",
            "|--------|-------|",
            f"| Min | {s.latency_min_ms:.1f} ms |",
            f"| p50 (median) | **{s.latency_p50_ms:.1f} ms** |",
            f"| p90 | {s.latency_p90_ms:.1f} ms |",
            f"| p95 | **{s.latency_p95_ms:.1f} ms** |",
            f"| p99 | {s.latency_p99_ms:.1f} ms |",
            f"| Max | {s.latency_max_ms:.1f} ms |",
            f"| Mean | {s.latency_mean_ms:.1f} ms |",
            f"| Std Dev | {s.latency_stddev_ms:.1f} ms |",
            "",
            "### Throughput & Reliability",
            "",
            f"| Throughput | **{s.throughput_rps:.2f} requests/s** |",
            "|------------|------|",
            f"| Total | {s.total_requests} |",
            f"| Successful | {s.successful} ({100-s.error_rate_pct:.1f}%) |",
            f"| Failed | {s.failed} ({s.error_rate_pct:.1f}%) |",
            f"| Avg Response Size | {s.avg_response_bytes:.0f} bytes |",
            "",
            "### HTTP Status Distribution",
            "",
            "| Status | Count |",
            "|--------|-------|",
        ]
        for code, cnt in sorted(s.status_distribution.items()):
            lines.append(f"| {code} | {cnt} |")

        lines += [
            "",
            "### Latency Histogram",
            "",
            "```",
            _ascii_histogram(s.raw_latencies_ms),
            "```",
            "",
            "---",
            "",
        ]

    # Phân tích
    verify_s = next((s for s in all_stats if "verify" in s.endpoint), None)
    detect_s = next((s for s in all_stats if "detect" in s.endpoint), None)

    lines += [
        "## Phân Tích Pipeline",
        "",
    ]
    if verify_s:
        lines += [
            f"### `/verify` — Pipeline Đầy Đủ",
            f"- **p50 = {verify_s.latency_p50_ms:.0f} ms**, **p95 = {verify_s.latency_p95_ms:.0f} ms**",
            "- Bao gồm các bước tuần tự:",
            "  1. EXIF decode + PIL → OpenCV BGR conversion",
            "  2. InsightFace `buffalo_l` SCRFD face detection (640×640 input)",
            "  3. MiniFASNetV2 ONNX anti-spoof liveness check (80×80 crop, scale=2.7)",
            "  4. ArcFace 512-dimensional embedding extraction + normalization",
            "  5. JSON serialization (512 float values)",
            "",
        ]
    if detect_s:
        lines += [
            f"### `/detect` — Chỉ Detection",
            f"- **p50 = {detect_s.latency_p50_ms:.0f} ms**, **p95 = {detect_s.latency_p95_ms:.0f} ms**",
            "- Chỉ bao gồm bước 1–2 (decode + SCRFD detection)",
            "",
        ]
    if verify_s and detect_s:
        diff_p50 = verify_s.latency_p50_ms - detect_s.latency_p50_ms
        diff_p95 = verify_s.latency_p95_ms - detect_s.latency_p95_ms
        lines += [
            "### Ước Lượng Overhead Per Stage",
            "",
            "| Stage | Latency ước tính |",
            "|-------|-----------------|",
            f"| Face Detection (SCRFD) | ~{detect_s.latency_p50_ms:.0f} ms (p50 detect) |",
            f"| FAS + ArcFace Embedding | ~{diff_p50:.0f} ms (p50 verify − detect) |",
            f"| Full Pipeline | {verify_s.latency_p50_ms:.0f} ms (p50) / {verify_s.latency_p95_ms:.0f} ms (p95) |",
            "",
        ]

    lines += [
        "> **Ghi chú:** Benchmark chạy trên CPU (CTX_ID=-1, không có GPU acceleration).",
        "> Kết quả phản ánh hiệu năng worst-case của môi trường production không có GPU.",
        "> Trong thực tế với GPU (CTX_ID=0, CUDA), latency dự kiến giảm 3-5x.",
        "",
    ]

    return "\n".join(lines)


# ──────────────────────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(description="AI Service Benchmark — Smart Attendance System")
    parser.add_argument("--host", default="localhost")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--rounds", type=int, default=50, help="Requests per endpoint (default: 50)")
    parser.add_argument("--concurrency", type=int, default=1,
                        help="Concurrent threads: 1=sequential (default), >1=parallel")
    parser.add_argument("--warmup", type=int, default=5, help="Warmup requests (default: 5)")
    parser.add_argument("--image", type=str, default=None,
                        help="Path to real face JPEG/PNG (recommended). If omitted: synthetic image.")
    parser.add_argument("--output-dir", type=str, default=".", help="Output directory for reports")
    parser.add_argument("--timeout", type=float, default=60.0, help="Per-request timeout (s)")
    parser.add_argument("--skip-detect", action="store_true")
    parser.add_argument("--skip-verify", action="store_true")
    args = parser.parse_args()

    base_url = f"http://{args.host}:{args.port}"
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    if not _HAS_HTTPX:
        print("⚠️  httpx not found — using urllib fallback. Install: pip install httpx")

    # Load/generate image
    if args.image:
        img_path = Path(args.image)
        if not img_path.exists():
            print(f"❌ Image not found: {img_path}", file=sys.stderr)
            sys.exit(1)
        image_bytes = img_path.read_bytes()
        image_info = f"`{img_path.name}` ({len(image_bytes)//1024} KB, real face)"
        print(f"📸 Using real image: {img_path} ({len(image_bytes)} bytes)")
    else:
        image_bytes = _generate_synthetic_face_jpeg(640)
        image_info = f"Synthetic 640×640 JPEG ({len(image_bytes)//1024} KB)"
        print(f"📸 Using synthetic image ({len(image_bytes)} bytes)")
        print("   ⚠️  Recommend: --image path/to/real_face.jpg for accurate InsightFace results")

    # Health check
    print(f"\n🔍 Checking {base_url}/health …", flush=True)
    code, body = _do_get(f"{base_url}/health", timeout=10.0)
    if code != 200:
        print(f"❌ Health check failed (HTTP {code}). Is the service running?", file=sys.stderr)
        sys.exit(1)
    try:
        h = json.loads(body)
        print(f"✅ Service OK — model={h.get('model')}, antispoof={h.get('antispoof')}")
    except Exception:
        print(f"✅ Service OK (HTTP {code})")

    all_stats: list[EndpointStats] = []
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    print(f"\n{'='*65}")
    print(f"  Smart Attendance AI Service Benchmark  |  {timestamp}")
    print(f"  Target: {base_url}")
    print(f"  Rounds: {args.rounds}  |  Concurrency: {args.concurrency}  |  Warmup: {args.warmup}")
    print(f"{'='*65}\n")

    if not args.skip_detect:
        print(f"📊 POST /api/faces/detect ({args.rounds} rounds) …")
        detect_stats = benchmark_endpoint(
            url=f"{base_url}/api/faces/detect",
            method="POST",
            image_bytes=image_bytes,
            rounds=args.rounds,
            concurrency=args.concurrency,
            timeout=args.timeout,
            warmup=args.warmup,
        )
        # Fix endpoint label
        detect_stats.endpoint = "api/faces/detect"
        all_stats.append(detect_stats)
        print(f"  ✅ p50={detect_stats.latency_p50_ms:.0f}ms | p95={detect_stats.latency_p95_ms:.0f}ms | "
              f"rps={detect_stats.throughput_rps:.2f} | errors={detect_stats.failed}\n")

    if not args.skip_verify:
        print(f"📊 POST /api/faces/verify ({args.rounds} rounds) …")
        verify_stats = benchmark_endpoint(
            url=f"{base_url}/api/faces/verify",
            method="POST",
            image_bytes=image_bytes,
            rounds=args.rounds,
            concurrency=args.concurrency,
            timeout=args.timeout,
            warmup=args.warmup,
        )
        verify_stats.endpoint = "api/faces/verify"
        all_stats.append(verify_stats)
        print(f"  ✅ p50={verify_stats.latency_p50_ms:.0f}ms | p95={verify_stats.latency_p95_ms:.0f}ms | "
              f"rps={verify_stats.throughput_rps:.2f} | errors={verify_stats.failed}\n")

    if not all_stats:
        print("⚠️  No endpoints were benchmarked.")
        return

    meta = {
        "timestamp": timestamp,
        "host": base_url,
        "model": "buffalo_l",
        "fas_enabled": True,
        "concurrency": args.concurrency,
        "rounds": args.rounds,
        "warmup": args.warmup,
        "image_info": image_info,
    }

    # Save JSON
    json_path = output_dir / "benchmark_report.json"
    json_path.write_text(json.dumps({"meta": meta, "results": [_stats_to_dict(s) for s in all_stats]},
                                    indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"💾 JSON: {json_path}")

    # Save Markdown
    md_path = output_dir / "benchmark_report.md"
    md_path.write_text(_format_markdown(all_stats, meta), encoding="utf-8")
    print(f"📄 Markdown: {md_path}")

    # Console summary
    print(f"\n{'='*65}")
    print(f"  TÓM TẮT")
    print(f"{'='*65}")
    print(f"{'Endpoint':<32} {'p50':>7} {'p95':>7} {'p99':>7} {'Mean':>7} {'RPS':>7} {'Err':>5}")
    print("-" * 65)
    for s in all_stats:
        ep = "/" + s.endpoint
        print(f"{s.method + ' ' + ep:<32} {s.latency_p50_ms:>6.0f}ms {s.latency_p95_ms:>6.0f}ms "
              f"{s.latency_p99_ms:>6.0f}ms {s.latency_mean_ms:>6.0f}ms {s.throughput_rps:>7.2f} {s.failed:>5}")
    print(f"{'='*65}\n")
    print(f"✅ Done. Reports saved to: {output_dir.resolve()}")


if __name__ == "__main__":
    main()
