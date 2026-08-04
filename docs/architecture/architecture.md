# 🏗️ Kiến trúc Hệ thống (Architecture Blueprint)

## 1. Kiến trúc Công nghệ (Tech Stack)
- **Framework**: Next.js 15 (App Router) với TypeScript để quản lý mã nguồn chặt chẽ.
- **Styling**: Tailwind CSS v4 (Vanilla — không dùng Shadcn/UI)
  - *Admin & Teacher*: Thiết kế riêng kế thừa DNA từ dự án SmartPresence. Bo góc 20px, Font `Oswald` (Heading) + `Inter` (Body). Tối ưu hóa cho màn hình lớn (PC/Tablet).
  - *Student*: Triển khai theo bản thiết kế UI Mockup có sẵn tại `plans/Screen_Plan/`. Mobile-first.
- **Icons**: Lucide React (`react-icons/lu`) — đồng bộ toàn bộ giao diện.
- **Quản lý trạng thái**: 
  - `Zustand`: Global State (UI state, current user, theme).
  - `TanStack Query`: Server State (Fetching, caching, mutations) — *chưa tích hợp, đang dùng mock data*.
- **Theme**: Hệ thống Dark/Light Mode hoàn chỉnh qua biến CSS `data-theme="dark"` + `localStorage`.
- **Xác thực (SSO 100% Google Login)**: Đăng nhập bằng Google (chỉ cho phép đuôi `@eiu.edu.vn`). JWT lưu trữ trong HttpOnly Cookie để đảm bảo an toàn tối đa. 
  - *JIT Provisioning (Cấp phát tài khoản tự động)*: Khi đăng nhập lần đầu, hệ thống tự động tạo tài khoản trong Database (role mặc định `student`).
  - *Onboarding*: Bắt buộc người dùng nhập Mã Số Sinh Viên (MSSV) để hoàn thiện hồ sơ ở lần đăng nhập đầu tiên.
- **Xử lý dữ liệu**: 
  - Ảnh khuôn mặt: Định dạng `multipart/form-data` và sử dụng `Zod` để validate dữ liệu đầu vào.
  - Excel (.xlsx): Thống nhất sử dụng thư viện **exceljs** (cho cả Frontend và Backend) để đọc và xuất file Excel.
- **Face Detection (Frontend)**: **Hệ thống kiểm tra khuôn mặt** chạy trải nghiệm trên trình duyệt để phát hiện khuôn mặt real-time trước khi chụp. Chỉ kiểm tra sự hiện diện — không check danh tính hay liveness.
- **Liveness Check (AI Service)**: **MiniFASNetV2** (Silent-Face-Anti-Spoofing, ONNX ~1.7MB) chạy trên server để kiểm tra ảnh thật/giả (chống ảnh in, ảnh màn hình).
- **Triển khai**: Docker để nhất quán môi trường phát triển và vận hành.

## 2. Cấu trúc Thư mục Admin (Đã tái cấu trúc)
Mỗi route (đường dẫn) được tổ chức theo pattern module hóa:
```
src/app/(desktop)/admin/
├── dashboard/
│   ├── page.tsx              # Orchestrator (import + compose)
│   ├── _types/index.ts       # StatCard, ClassItem
│   ├── _utils/index.ts       # STATS, ACTIVE_CLASSES (mock data)
│   └── _components/
│       ├── StatsGrid.tsx     # Thẻ thống kê gradient
│       └── ClassMonitorTable.tsx # Bảng giám sát lớp học
│
├── classes/
│   ├── page.tsx
│   ├── _types/index.ts       # ClassListItem
│   ├── _utils/index.ts       # ALL_CLASSES, sortClasses
│   ├── _components/
│   │   └── ClassesTable.tsx  # Bảng danh sách lớp
│   └── [id]/
│       ├── page.tsx
│       ├── _types/index.ts   # Student
│       ├── _utils/index.ts   # MOCK_STUDENTS
│       ├── _hooks/index.ts   # useAttendance
│       └── _components/
│           └── AttendanceTable.tsx  # Điểm danh Radio (SmartPresence DNA)
│
├── users/
│   ├── page.tsx
│   ├── _types/index.ts       # User
│   ├── _utils/index.ts       # daysAgo, faceStatus, MOCK_USERS
│   ├── _hooks/index.ts       # useUserPanel, useUserFilter
│   └── _components/
│       ├── UsersTable.tsx    # Bảng danh sách người dùng
│       └── UserDetailPanel.tsx # Slide-over panel chỉnh sửa
│
└── layout.tsx                # Admin layout wrapper
```
Prefix `_` trên thư mục (`_components`, `_types`...) để Next.js không nhận diện chúng là route.

## 2b. Cấu trúc Thư mục Student Mobile (Đã triển khai)
Áp dụng cùng pattern module hóa như Admin:
```
src/app/(mobile)/student/
├── layout.tsx                 # StudentLayoutWrapper + BottomTabBar
├── dashboard/
│   ├── page.tsx              # Orchestrator
│   ├── _types/index.ts       # TodaySession, StudentUser
│   ├── _utils/index.ts       # MOCK_USER, MOCK_TODAY_SESSIONS, helpers
│   └── _components/
│       ├── DashboardHeader.tsx    # Header gradient + avatar
│       ├── TimeStatusCard.tsx     # Ngày/giờ + trạng thái buổi học
│       ├── LocationGuide.tsx      # Hướng dẫn bật GPS + animation
│       └── TodaySchedule.tsx      # Danh sách buổi học hôm nay
│
├── checkin/[session_id]/
│   ├── page.tsx              # Orchestrator (3 bước: face → location → success)
│   ├── _types/index.ts       # CheckinStep, FaceResult, LocationResult, SessionInfo
│   ├── _utils/
│   │   ├── index.ts          # simulateFaceVerify, GPS constants
│   │   └── cameraErrors.ts   # parseCameraError, CameraErrorDetail
│   ├── _hooks/index.ts       # useCheckin (state machine face→location→success)
│   └── _components/
│       ├── StepIndicator.tsx      # Progress bar 2 bước
│       ├── FaceVerifyStep.tsx     # Camera + capture + verify
│       ├── LocationVerifyStep.tsx # GPS auto-detect
│       ├── SuccessResult.tsx      # Kết quả thành công
│       └── CameraErrorState.tsx   # Xử lý lỗi camera
│
├── face-register/
│   ├── page.tsx              # Orchestrator (đã refactor)
│   ├── _types/index.ts       # FaceRegisterStep, FaceRegisterState
│   ├── _utils/index.ts       # REGISTER_STEPS (1 bước: thẳng), CAPTURE_DELAY_MS
│   ├── _hooks/index.ts       # useFaceRegister (state machine 1 bước)
│   └── _components/
│       ├── StepProgress.tsx       # Thanh tiến trình
│       ├── CameraFrame.tsx        # Khung camera + MediaPipe face detection + nút chụp
│       └── SuccessState.tsx       # Kết quả thành công + actions
│
└── history/
    ├── page.tsx              # Orchestrator
    ├── _types/index.ts       # AttendanceRecord, AttendanceSummaryStats, FilterStatus
    ├── _utils/index.ts       # MOCK_ATTENDANCE_RECORDS, computeSummaryStats, helpers
    └── _components/
        ├── AttendanceSummary.tsx   # Thẻ thống kê (Có mặt/Trễ/Vắng)
        └── HistoryList.tsx        # Danh sách + bộ lọc theo trạng thái
```

## 3. Cấu trúc Components dùng chung
```
src/components/
└── layout/
    ├── admin/
    │   ├── AdminLayoutWrapper.tsx  # Client wrapper (sidebar + header + theme)
    │   ├── Sidebar.tsx             # Navigation sidebar (Lucide icons)
    │   └── Header.tsx              # Top header + theme toggle
    └── student/
        ├── StudentLayoutWrapper.tsx # Mobile layout wrapper
        ├── MobileHeader.tsx         # Sticky header with back button
        └── BottomTabBar.tsx         # Bottom navigation tabs

src/context/
└── LanguageContext.tsx             # i18n context (VN/EN)
```

## 4. Chiến lược xử lý Dữ liệu Đặc thù & Bảo mật
- **Bảo mật Tọa độ GPS (Server-only Validation)**:
  - Client chỉ thu thập raw `{latitude, longitude, accuracy}` từ browser → gửi nguyên bản lên server.
  - Server tự truy vấn tọa độ phòng học + radius từ DB → tính khoảng cách (Haversine) → accept/reject.
  - ⚠️ Client **KHÔNG ĐƯỢC** biết tọa độ phòng hay bán kính cho phép (tránh reverse engineering).
  - ⚠️ Client **KHÔNG ĐƯỢC** tự tính distance hay validate withinRange (tránh Console inject bypass).
- **Tối ưu Băng thông**: Tự động nén ảnh và crop ảnh ở client-side (square ratio 1:1) trước khi truyền tải qua request `multipart/form-data`.
- **Bảo mật Phân quyền**: Sử dụng Next.js Middleware chặn/chuyển hướng các request truy cập trái phép dựa trên `role_id` trích xuất từ JWT token ở HttpOnly Cookie.
- **Virtual Camera Guard (Frontend)**:
  - Utility `VirtualCameraGuard.ts` quét `enumerateDevices()` + stream track label để phát hiện virtual camera.
  - Blacklist 20+ từ khóa: OBS, ManyCam, CamTwist, XSplit, Snap Camera, DroidCam, FaceRig, ...
  - Nếu phát hiện → dừng stream ngay lập tức → hiển thị overlay cảnh báo → block chụp ảnh.
  - Tích hợp vào cả 2 luồng: **Checkin** (`FaceVerifyStep.tsx`) và **Face Register** (`CameraFrame.tsx`).
  - ⚠️ Hạn chế: Attacker có thể rename device (cần kết hợp server-side liveness).
- **Face Detection (Frontend — Hệ thống kiểm tra khuôn mặt)**:
  - Sử dụng thư viện chạy trực tiếp trên trình duyệt.
  - Tải Model phù hợp từ CDN.
  - Chạy ở chế độ `VIDEO` để detect real-time trên camera stream.
  - Chỉ kiểm tra **sự hiện diện khuôn mặt** (face detected + confidence) — KHÔNG kiểm tra danh tính hay liveness.
  - Cho phép chụp ảnh khi confidence > 0.5.
- **Liveness Check (AI Service — MiniFASNetV2)**:
  - Chạy trên AI Service (FastAPI + ONNX Runtime).
  - Kiểm tra ảnh thật/giả (chống ảnh in, ảnh màn hình) trước khi nhận diện khuôn mặt.
  - Nếu FAKE → reject 403 Forbidden.
- **Nguyên tắc bảo mật cốt lõi**:
  - ⚠️ Mọi validation logic (GPS, face match, liveness) PHẢI chạy trên server. Client chỉ là UI.
  - ⚠️ KHÔNG BAO GIỜ tin tưởng dữ liệu từ client mà không verify ở server.
  - ⚠️ Student ID trích xuất từ JWT token, KHÔNG nhận từ request body (chống impersonation).
- **Tách biệt Xử lý File Excel (.xlsx)**:
  - *Xuất báo cáo (Export)*: Xử lý trực tiếp ở Client-side (Frontend) thông qua thư viện `exceljs` để giảm tải cho server. Dữ liệu thô JSON nhận từ API sẽ được định dạng đẹp mắt (tô màu theo chuyên cần, căn chỉnh độ rộng cột, tạo tiêu đề) và lưu về máy khách hàng.
  - *Nhập dữ liệu (Import)*: Bỏ chức năng Import User. Admin chỉ cần Import Danh sách lớp (Class Enrollment) gồm `Mã Lớp` và `MSSV`. Khi sinh viên login và khai báo MSSV qua màn hình Onboarding, hệ thống tự động khớp MSSV vào lớp học.

