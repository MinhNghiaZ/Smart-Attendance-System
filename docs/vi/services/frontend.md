> 🌐 Ngôn ngữ: [English](../../../frontend/README.md) | **Tiếng Việt**

# Frontend Service (`attendance-frontend`)

Ứng dụng web Next.js 16 (App Router, `output: 'standalone'`, Turbopack) phục vụ 3 giao diện theo vai trò: portal desktop cho **Admin** và **Giảng viên**, và giao diện PWA ưu tiên di động cho **Sinh viên**.

## Công Nghệ Chính

- **Framework:** Next.js 16, React 19, TypeScript
- **Giao diện:** Tailwind CSS v4 (hỗ trợ Dark/Light mode)
- **Đa ngôn ngữ:** `next-intl` (`./src/i18n/request.ts`, lưu cookie `NEXT_LOCALE`, `vi` / `en`)
- **State & Dữ liệu:** Zustand (UI state), TanStack Query (server state), Axios (`src/lib/api-client.ts` dùng `withCredentials` & hàng đợi `/auth/refresh` tự động)
- **Thị giác trình duyệt & Chặn gian lận:** MediaPipe BlazeFace (phát hiện mặt & cắt vuông 1:1 trước khi gửi) + `VirtualCameraGuard` (chặn OBS/ManyCam/DroidCam...)
- **Báo cáo:** Xuất `.xlsx` hoàn toàn ở phía trình duyệt bằng **ExcelJS**
- **Kiểm thử:** Vitest + React Testing Library + Playwright (Chrome)

## Nhóm Route & Quy Ước Thư Mục

```text
frontend/
├── e2e/
│   ├── checkin-result.visual.spec.ts  # Fixture UI kết quả điểm danh (không cần DB/AI)
│   ├── checkin-camera.visual.spec.ts  # Fixture trạng thái camera (không cần camera thật)
│   ├── full-roles-ui.spec.ts          # E2E 23 màn hình / 3 vai trò (cần backend chạy thật)
│   └── capture-simulation-ui.spec.ts  # Script chụp ảnh mô phỏng 600 sinh viên
├── next.config.ts                     # standalone, rewrite /api/*, security headers
└── src/
    ├── proxy.ts                       # Next.js 16 guard xác thực & vai trò (export proxy as middleware)
    ├── i18n/                          # Cấu hình next-intl
    ├── lib/                           # api-client.ts, errors.ts, validators.ts, API hooks
    └── app/
        ├── login/, forgot-password/, unauthorized/, page.tsx
        ├── (desktop)/admin/           # dashboard, users, subjects, rooms, network, classes, classes/[id], setup-class, logs, settings
        ├── (desktop)/lecturer/        # dashboard, classes, classes/[id], timetable, students, disputes, settings
        └── (mobile)/student/          # dashboard, face-register, checkin/[session_id], history, disputes, settings
```

Mỗi route dùng tiền tố `_` để Next.js bỏ qua khỏi router: `_components/`, `_hooks/`, `_types/`, `_utils/`.

## Hành Vi Quan Trọng & Lưu Ý Bảo Mật

- **Proxy `/api/*` (`next.config.ts`):** Mọi request trình duyệt gọi `/api/*` và được Next.js chuyển tiếp tới `${BACKEND_URL}/:path*` (`http://localhost:3001` local, `http://backend:3001` trong Docker) giúp giữ cookie `HttpOnly` cùng origin.
- **Guard route (`src/proxy.ts`):** Bảo vệ `/admin/:path*`, `/lecturer/:path*`, `/student/:path*`, chuyển hướng về `/login?redirect=...` khi thiếu token hoặc đưa về đúng dashboard khi sai vai trò. RBAC phía NestJS vẫn là lớp kiểm soát chính.
- **Header bảo mật (`next.config.ts`):** `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`.
- **Nguyên tắc không tin client:** Mọi đánh giá GPS và ngưỡng khuôn mặt thực hiện phía server. Khi GPS timeout hoặc bị từ chối, frontend không bịa tọa độ và không tự chặn điểm danh mà hiển thị kết quả từ server (`3/3`, `2/3`, `1/3`).
- **Yêu cầu HTTPS:** Trình duyệt di động bắt buộc **HTTPS** (hoặc `localhost`) để bật camera và GPS.
- **Hạng mục nâng cấp Phase 2:** Self-host file WASM/model của MediaPipe BlazeFace tại `frontend/public/` thay vì tải từ CDN ngoài (xem [`docs/vi/ROADMAP.md`](../ROADMAP.md)).

## Biến Môi Trường (`frontend/.env.local`)

Sao chép từ [`frontend/.env.example`](../../../frontend/.env.example): `BACKEND_URL`, `NEXT_PUBLIC_API_URL` (mặc định `/api`), `NEXT_PUBLIC_REALTIME_MODE` (`real`), `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (tùy chọn, truyền qua Docker build `ARG`).

## Lệnh Thường Dùng (chạy trong `frontend/`)

```sh
npm ci                                 # Cài đặt dependency
npm run dev                            # Chạy dev server Turbopack (0.0.0.0:3000)
npm run build                          # Build production standalone + kiểm tra TypeScript
npm run lint                           # Chạy ESLint
npm test                               # Chạy Vitest unit & hook test
npx playwright install chrome          # Cài Chrome cho Playwright
npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts
npx playwright test e2e/full-roles-ui.spec.ts   # Cần backend + DB đã seed
```
