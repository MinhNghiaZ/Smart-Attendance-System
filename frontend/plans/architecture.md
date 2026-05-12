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
- **Xử lý dữ liệu**: Multipart/form-data cho hình ảnh khuôn mặt và `Zod` để xác thực dữ liệu đầu vào.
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

## 3. Cấu trúc Components dùng chung
```
src/components/
└── layout/admin/
    ├── AdminLayoutWrapper.tsx  # Client wrapper (sidebar + header + theme)
    ├── Sidebar.tsx             # Navigation sidebar (Lucide icons)
    └── Header.tsx              # Top header + theme toggle
```

## 4. Chiến lược xử lý Dữ liệu Đặc thù & Bảo mật
- **Bảo mật Tọa độ**: Ẩn toàn bộ thông tin về bán kính phòng học (radius) ở phía Front-end để ngăn chặn hành vi gian lận (cheat) tọa độ. Tọa độ client sẽ được gửi nguyên bản lên server để xác thực ngầm.
- **Tối ưu Băng thông**: Tự động nén ảnh và crop ảnh ở client-side (square ratio 1:1) trước khi truyền tải qua request `multipart/form-data`.
- **Bảo mật Phân quyền**: Sử dụng Next.js Middleware chặn/chuyển hướng các request truy cập trái phép dựa trên `role_id` trích xuất từ JWT token ở HttpOnly Cookie.
