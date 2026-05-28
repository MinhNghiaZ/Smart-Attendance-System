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
- **Xác thực**: JWT lưu trữ trong HttpOnly Cookie để đảm bảo an toàn tối đa.
- **Xử lý dữ liệu**: 
  - Ảnh khuôn mặt: Định dạng `multipart/form-data` và sử dụng `Zod` để validate dữ liệu đầu vào.
  - Excel (.xlsx): Thống nhất sử dụng thư viện **exceljs** (cho cả Frontend và Backend) để đọc và xuất file Excel.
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
│   ├── _utils/index.ts       # REGISTER_STEPS, CAPTURE_DELAY_MS
│   ├── _hooks/index.ts       # useFaceRegister (state machine 3 bước)
│   └── _components/
│       ├── StepProgress.tsx       # Thanh tiến trình 3 bước
│       ├── CameraFrame.tsx        # Khung camera + instruction + nút chụp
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
- **Bảo mật Tọa độ**: Ẩn toàn bộ thông tin về bán kính phòng học (radius) ở phía Front-end để ngăn chặn hành vi gian lận (cheat) tọa độ. Tọa độ client sẽ được gửi nguyên bản lên server để xác thực ngầm.
- **Tối ưu Băng thông**: Tự động nén ảnh và crop ảnh ở client-side (square ratio 1:1) trước khi truyền tải qua request `multipart/form-data`.
- **Bảo mật Phân quyền**: Sử dụng Next.js Middleware chặn/chuyển hướng các request truy cập trái phép dựa trên `role_id` trích xuất từ JWT token ở HttpOnly Cookie.
- **Tách biệt Xử lý File Excel (.xlsx)**:
  - *Xuất báo cáo (Export)*: Xử lý trực tiếp ở Client-side (Frontend) thông qua thư viện `exceljs` để giảm tải cho server. Dữ liệu thô JSON nhận từ API sẽ được định dạng đẹp mắt (tô màu theo chuyên cần, căn chỉnh độ rộng cột, tạo tiêu đề) và lưu về máy khách hàng.
  - *Nhập dữ liệu (Import)*: Gửi file dạng `.xlsx` lên Server-side (Backend NestJS). Backend sử dụng `exceljs` để đọc dữ liệu, kiểm tra hợp lệ toàn bộ file trước khi thực hiện bulk insert/update vào database nhằm tránh dữ liệu rác. Dùng chung một cấu trúc cột giống file Export để làm template.
