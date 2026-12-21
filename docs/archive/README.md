> 🌐 Language: **English & Tiếng Việt** | Back to: [README](../../README.md) · [README (VI)](../../README.vi.md)

# Archived Documentation / Tài Liệu Lưu Trữ Lịch Sử

> [!WARNING]
> **English:** Everything inside `docs/archive/` is a **historical development record** preserved for auditability and design context. Many files here describe superseded architectures, legacy August 2026 benchmarks (prior to AI model pruning and threadpool optimization), removed features (e.g., the sunglasses occlusion heuristic removed on November 18, 2026), or early mock-data drafts.
> **Always consult the active documentation first** ([`README.md`](../../README.md), [`docs/HANDOVER.md`](../HANDOVER.md), [`docs/DEPLOYMENT.md`](../DEPLOYMENT.md), [`docs/architecture/architecture.md`](../architecture/architecture.md), [`docs/api/api_design.md`](../api/api_design.md), and [`docs/testing/TEST_REPORT.md`](../testing/TEST_REPORT.md)).
>
> **Tiếng Việt:** Toàn bộ tài liệu trong `docs/archive/` là **hồ sơ phát triển lịch sử** được giữ lại nhằm phục vụ truy vết và tham khảo bối cảnh thiết kế. Nhiều file mô tả kiến trúc cũ, số liệu benchmark tháng 8/2026 (trước khi tối ưu model AI và threadpool), tính năng đã gỡ bỏ (ví dụ: kiểm tra kính râm đã gỡ ngày 18/11/2026) hoặc bản nháp ban đầu.
> **Luôn ưu tiên bộ tài liệu hiện hành** ([`README.vi.md`](../../README.vi.md), [`docs/vi/HANDOVER.md`](../vi/HANDOVER.md), [`docs/vi/DEPLOYMENT.md`](../vi/DEPLOYMENT.md), [`docs/vi/architecture.md`](../vi/architecture.md), [`docs/vi/api_design.md`](../vi/api_design.md), và [`docs/vi/TEST_REPORT.md`](../vi/TEST_REPORT.md)).

## Archive Directory Map / Cấu Trúc Thư Mục Lưu Trữ

| Folder | Contents (EN) | Nội dung (VI) | Superseded By / Thay thế bởi |
| --- | --- | --- | --- |
| `ContextRecord/` | Early feature notes, walkthroughs, access/demo guides | Ghi chú tính năng, walkthrough và hướng dẫn truy cập giai đoạn đầu | [`docs/HANDOVER.md`](../HANDOVER.md), [`docs/DEPLOYMENT.md`](../DEPLOYMENT.md) |
| `backend-context/` | Backend phase walkthroughs, early SQL schema dump (`01-schema.sql`), geofencing notes | Nhật ký triển khai backend từng giai đoạn, schema SQL cũ, ghi chú geofencing | [`backend/README.md`](../../backend/README.md), [`docs/architecture/architecture.md`](../architecture/architecture.md) |
| `ai-service-context/` | InsightFace/FAS research notes, old setup commands, Phase 4 walkthrough | Tài liệu nghiên cứu InsightFace/FAS, lệnh chạy cũ, walkthrough Phase 4 | [`ai-service/README.md`](../../ai-service/README.md) |
| `benchmarks/` | Legacy August 2026 performance & concurrency benchmarks *(pre-optimization, pre-MobileNetV2)* | Số liệu benchmark tháng 8/2026 *(trước khi tối ưu `buffalo_l` và `run_in_threadpool`)* | [`docs/testing/TEST_REPORT.md`](../testing/TEST_REPORT.md), [`docs/testing/LIVE_SIMULATION_REPORT.md`](../testing/LIVE_SIMULATION_REPORT.md) |
| `legacy-docs/` | Superseded `DEPLOY_GUIDE.md`, `master_plan.md`, `PRD.md`, August changelog, incident report, `.docx` runbook | `DEPLOY_GUIDE.md`, `master_plan.md`, `PRD.md`, changelog tháng 8, báo cáo sự cố, runbook `.docx` cũ | [`docs/DEPLOYMENT.md`](../DEPLOYMENT.md), [`docs/ROADMAP.md`](../ROADMAP.md), [`docs/HANDOVER.md`](../HANDOVER.md) |
| `superpowers/` | Historical implementation plans & design specs (Aug–Nov 2026) | Kế hoạch và đặc tả thiết kế nội bộ giai đoạn 8–11/2026 | [`docs/architecture/architecture.md`](../architecture/architecture.md), [`docs/testing/quality-gates.md`](../testing/quality-gates.md) |
| `ui/` | Early mobile/desktop screen planning notes & reference image | Ghi chú quy hoạch màn hình và ảnh tham khảo ban đầu | [`frontend/README.md`](../../frontend/README.md) |
