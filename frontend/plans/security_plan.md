# 🛡️ Security Plan — Smart Attendance System

> Tài liệu tổng hợp toàn bộ biện pháp bảo mật, trạng thái hiện tại, và UI hiển thị lỗi bảo mật cho người dùng.

---

## 1. Tổng Quan Kiến Trúc Bảo Mật

```
┌──────────────────────────────────────────────────────────────┐
│                    FRONTEND (Next.js)                         │
│                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────────┐  │
│  │ JWT Cookie  │  │ Virtual Cam  │  │ Face Verification  │  │
│  │ Middleware  │  │    Guard     │  │  (face detect only)│  │
│  │   (RBAC)    │  │              │  │                    │  │
│  └──────┬──────┘  └──────┬───────┘  └────────┬───────────┘  │
│         │                │                    │              │
│         │     Raw GPS + Raw Image + session_id               │
│         └──────────────┬─┬────────────────────┘              │
└────────────────────────┼─┼───────────────────────────────────┘
                         │ │
                    HTTPS │ │ HttpOnly Cookie
                         │ │
┌────────────────────────┼─┼───────────────────────────────────┐
│                  BACKEND (NestJS)                             │
│                         │ │                                  │
│  ┌──────────────┐  ┌───┴─┴────────┐  ┌───────────────────┐  │
│  │ JWT Verify + │  │ GPS Validate │  │ Rate Limiting     │  │
│  │ Role Check   │  │ (Haversine)  │  │ + Audit Logging   │  │
│  └──────────────┘  └──────────────┘  └───────────────────┘  │
│                         │                                    │
│                    ┌────┴────┐                               │
│                    │ AI Svc  │                               │
│                    └────┬────┘                               │
└─────────────────────────┼────────────────────────────────────┘
                          │
┌─────────────────────────┼────────────────────────────────────┐
│               AI SERVICE (FastAPI)                           │
│                         │                                    │
│  ┌──────────────┐  ┌───┴──────────┐                         │
│  │ MiniFASNetV2 │  │ InsightFace  │                         │
│  │  (Liveness)  │  │(Recognition) │                         │
│  └──────────────┘  └──────────────┘                         │
└──────────────────────────────────────────────────────────────┘
```

---

## 2. Các Lớp Bảo Mật Hiện Tại

### 2.1 Xác thực & Phân quyền (Authentication & RBAC)

| Biện pháp | Trạng thái | File liên quan | Ghi chú |
|---|---|---|---|
| JWT HttpOnly Cookie (`sas_token`) | ✅ Đã thiết kế | [api-client.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/api-client.ts) | `credentials: 'include'`, chống XSS |
| Auto-redirect 401 → `/login` | ✅ Đã implement | [api-client.ts#L139-L142](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/api-client.ts#L139-L142) | |
| Auto-redirect 403 → `/unauthorized` | ✅ Đã implement | [api-client.ts#L144-L147](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/api-client.ts#L144-L147) | |
| Trang `/unauthorized` (UI) | ✅ Đã implement | [unauthorized/page.tsx](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/unauthorized/page.tsx) | Shield icon + nút đăng nhập lại |
| Next.js Middleware RBAC (Edge) | ❌ Chưa implement | Thiết kế trong [middleware_logic.md](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/plans/middleware_logic.md) | Cần thư viện `jose` |
| Google Token Verification | ❌ Chưa implement (Backend) | API Route Auth | Verify qua `google-auth-library` (Chống Fake Token) |
| Student ID từ JWT (không từ body) | ✅ Đã thiết kế | Ghi trong [api_design.md](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/plans/api_design.md) | Chống impersonation |

---

### 2.2 GPS Location Verification

| Biện pháp | Trạng thái | File liên quan | Ghi chú |
|---|---|---|---|
| Client chỉ gửi raw GPS, KHÔNG validate local | ✅ Đã implement | [useCheckin](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/index.ts) | Đã xóa `CLASSROOM_COORDS`, `MAX_DISTANCE_METERS`, `getDistance()` |
| Server-side Haversine distance check | ❌ Chưa implement (Backend) | — | Cần NestJS API |
| Ẩn tọa độ phòng học khỏi Frontend | ✅ Đã implement | [_utils/index.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_utils/index.ts) | Không còn thông tin nhạy cảm |
| GPS accuracy check (reject accuracy > 100m) | ❌ Chưa implement (Backend) | — | Phát hiện một số mock GPS app |

**UI hiển thị cho người dùng khi GPS thất bại:**

| Kịch bản | UI hiện tại | Trạng thái |
|---|---|---|
| GPS bị từ chối quyền | ✅ `toast.error('Bạn đã từ chối cấp quyền...')` | Có UI |
| Không có tín hiệu GPS | ✅ `toast.error('Không thể lấy được thông tin Vị trí...')` | Có UI |
| GPS timeout | ✅ `toast.error('Quá thời gian yêu cầu...')` | Có UI |
| Vị trí ngoài phạm vi (server reject) | ✅ `toast.error(serverResult.message)` | Có UI (mock) |
| Lỗi kết nối server | ✅ `toast.error('Lỗi kết nối server...')` | Có UI |
| Mock GPS detected | ❌ **Không có** | ⚠️ Web app không detect được mock GPS |

---

### 2.3 Face Recognition & Anti-Spoofing

| Biện pháp | Trạng thái | File liên quan | Ghi chú |
|---|---|---|---|
| Face Detection (FE face detect) | ✅ Đã implement | [useFaceDetection.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_hooks/useFaceDetection.ts) | Chỉ check sự hiện diện, không check danh tính |
| MiniFASNetV2 (liveness check) | ✅ Đã implement (AI Service) | `ai-service/app/antispoof_engine.py` | Chống ảnh in (~99%), screen replay (~97%) |
| InsightFace recognition | ✅ Đã implement (AI Service) | `ai-service/app/face_engine.py` | 512-d embedding, buffalo_l model |
| Virtual Camera Guard | ✅ Đã implement (FE) | [VirtualCameraGuard.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/_utils/VirtualCameraGuard.ts) | Blacklist 20+ từ khóa |
| Challenge-Response Liveness | ❌ Chưa implement | — | Yêu cầu hành động ngẫu nhiên (nháy mắt, quay đầu) |
| Multi-frame capture | ❌ Chưa implement | — | Chụp 3-5 frame ngẫu nhiên thay vì 1 |

**UI hiển thị cho người dùng khi Face thất bại:**

| Kịch bản | UI hiện tại | Trạng thái |
|---|---|---|
| Khuôn mặt không trong khung | ✅ `detectionStatus='lost'` → viền đỏ + icon cảnh báo + text "Khuôn mặt đã rời khung hình!" | Có UI |
| Khuôn mặt đang quét | ✅ `detectionStatus='scanning'` → viền cam + text "Đang quét..." | Có UI |
| Khuôn mặt phát hiện thành công | ✅ `detectionStatus='detected'` → viền xanh + countdown + confidence badge | Có UI |
| AI Model đang tải | ✅ Overlay tím "Đang tải hệ thống..." | Có UI |
| AI Model lỗi | ✅ Overlay đỏ "Lỗi tải AI Model" + error message | Có UI |
| **Virtual camera bị chặn** | ✅ Overlay đỏ "Camera ảo bị chặn" + tên device + nút Thử lại | Có UI |
| Camera bị từ chối quyền | ✅ `CameraErrorState` → "Chưa cấp quyền Camera" + hướng dẫn | Có UI |
| Camera không tìm thấy | ✅ `CameraErrorState` → "Không tìm thấy Camera" | Có UI |
| Camera bị chiếm dụng | ✅ `CameraErrorState` → "Camera đang bị chiếm dụng" | Có UI |
| Camera cần HTTPS | ✅ `CameraErrorState` → "Lỗi bảo mật trình duyệt" | Có UI |
| Face verify thất bại (server) | ✅ Overlay đỏ "Xác thực khuôn mặt thất bại" + message + nút Thử lại | Có UI |
| Ảnh giả mạo (spoofing - server) | ⚠️ **Chung message** với face fail: "Khuôn mặt không khớp hoặc phát hiện ảnh giả mạo" | Có UI nhưng chung chung |
| Upload ảnh thất bại | ✅ `toast.error('Không thể tải ảnh lên máy chủ...')` | Có UI |

---

### 2.4 Camera & Browser Security

| Biện pháp | Trạng thái | File liên quan | Ghi chú |
|---|---|---|---|
| CameraPolyfill (legacy support) | ✅ Đã implement | [CameraPolyfill.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/_utils/CameraPolyfill.ts) | Modern + Legacy API |
| HTTPS requirement check | ✅ Đã implement | [CameraPolyfill.ts#L126](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/_utils/CameraPolyfill.ts#L126) | `HTTPS_REQUIRED` error |
| Camera error parsing chi tiết | ✅ Đã implement | [cameraErrors.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/app/(mobile)/student/checkin/[session_id]/_utils/cameraErrors.ts) | 7 loại lỗi camera |

---

### 2.5 Error Handling System

| Biện pháp | Trạng thái | File liên quan |
|---|---|---|
| ErrorCode enum (16 loại) | ✅ Đã implement | [errors.ts](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/errors.ts) |
| Error messages tiếng Việt | ✅ Đã implement | [errors.ts#L39-L62](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/errors.ts#L39-L62) |
| API error parsing từ status code | ✅ Đã implement | [errors.ts#L112-L135](file:///c:/Users/Maytinh/Desktop/Smart-Attendance-System/frontend/src/lib/errors.ts#L112-L135) |
| `FACE_NOT_MATCHED` error code | ✅ Đã định nghĩa | "Khuôn mặt không khớp. Vui lòng thử lại." |
| `FACE_NOT_REGISTERED` error code | ✅ Đã định nghĩa | "Chưa đăng ký khuôn mặt." |
| `LOCATION_REJECTED` error code | ✅ Đã định nghĩa | "Vị trí nằm ngoài phạm vi phòng học." |
| `ALREADY_CHECKED_IN` error code | ✅ Đã định nghĩa | "Bạn đã điểm danh cho buổi học này rồi." |
| `SPOOF_DETECTED` error code | ❌ **Chưa có** | ⚠️ Cần thêm mã lỗi riêng cho anti-spoofing |
| `VIRTUAL_CAMERA_DETECTED` error code | ❌ **Chưa có** | ⚠️ Chỉ handle ở FE, chưa có ErrorCode |

---

## 3. Lỗ Hổng Còn Tồn Tại & Rủi Ro

### 🔴 Rủi ro cao

| # | Lỗ hổng | Mô tả | Giải pháp |
|---|---|---|---|
| 1 | Mock GPS App (Android) | App giả GPS chạy trên Android không cần root. Web app KHÔNG detect được. | Chỉ detect được ở native app. Kết hợp accuracy check + audit. |
| 2 | Console inject GPS | Mặc dù đã chuyển check sang server, attacker vẫn có thể override `navigator.geolocation` để gửi GPS giả. Server validate sẽ chặn nếu tọa độ giả nằm ngoài radius. | ✅ Đã giảm thiểu (server validate) |
| 3 | Virtual camera rename | Attacker đổi tên device virtual camera → bypass blacklist. | Kết hợp challenge-response liveness |
| 4 | Burp Suite intercept | Thay ảnh trong request → gửi ảnh thật đã chuẩn bị sẵn. | Server-side liveness + request signing |

### 🟡 Rủi ro trung bình

| # | Lỗ hổng | Mô tả | Giải pháp |
|---|---|---|---|
| 5 | Deepfake realtime | DeepFaceLive + virtual camera (renamed). MiniFASNetV2 không chống deepfake. | Challenge-response liveness (tương lai) |
| 6 | Browser extension inject | Extension đọc DOM, override functions. | CSP headers + subresource integrity |
| 7 | Middleware RBAC chưa implement | Route protection chỉ ở client-side. | Implement `src/middleware.ts` với `jose` |

### 🟢 Đã được bảo vệ

| # | Mối đe dọa | Biện pháp |
|---|---|---|
| 8 | Ảnh in giấy | ✅ MiniFASNetV2 (~99%) |
| 9 | Ảnh trên màn hình | ✅ MiniFASNetV2 (~97%) |
| 10 | Token theft (XSS) | ✅ HttpOnly Cookie |
| 11 | GPS info leak | ✅ Đã xóa tọa độ phòng khỏi FE |
| 12 | Virtual camera phổ biến | ✅ VirtualCameraGuard blacklist |
| 13 | Camera hijack | ✅ CameraErrorState chi tiết |

---

## 4. Checklist UI Hiển Thị Lỗi Bảo Mật

### ✅ Đã có UI cho người dùng

| Kịch bản bảo mật | Component | Dạng hiển thị | Message |
|---|---|---|---|
| Truy cập trái phép (403) | `unauthorized/page.tsx` | Full page | "Không có quyền truy cập" + Shield icon |
| Virtual camera bị chặn | `FaceVerifyStep.tsx`, `CameraFrame.tsx` | Overlay đỏ trong khung camera | "Camera ảo bị chặn" + tên device + nút Thử lại |
| Camera chưa cấp quyền | `CameraErrorState.tsx` | Overlay trong khung camera | "Chưa cấp quyền Camera" + hướng dẫn |
| Camera cần HTTPS | `CameraErrorState.tsx` | Overlay trong khung camera | "Lỗi bảo mật trình duyệt" |
| Khuôn mặt không khớp | `FaceVerifyStep.tsx` | Overlay đỏ + icon ⚠️ | "Xác thực khuôn mặt thất bại" + nút Thử lại |
| GPS từ chối quyền | `useCheckin.ts` | Toast error (đỏ) | "Bạn đã từ chối cấp quyền..." |
| GPS ngoài phạm vi | `useCheckin.ts` | Toast error (đỏ) | Server message (mock: "Vị trí không hợp lệ") |
| GPS timeout | `useCheckin.ts` | Toast error (đỏ) | "Quá thời gian yêu cầu..." |
| Upload ảnh thất bại | `FaceVerifyStep.tsx` | Toast error (đỏ) | "Không thể tải ảnh lên máy chủ" |
| AI Model lỗi | `FaceVerifyStep.tsx` | Overlay trong khung camera | "Lỗi tải AI Model" |

### ⚠️ Chưa có UI hoặc cần cải thiện

| Kịch bản bảo mật | Vấn đề | Đề xuất |
|---|---|---|
| Ảnh giả mạo (spoofing) bị AI reject | Chung message với face fail, không phân biệt rõ | Thêm `SPOOF_DETECTED` ErrorCode + message riêng: "Phát hiện ảnh giả mạo. Vui lòng sử dụng camera thật." |
| Virtual camera detected (log server) | Chỉ xử lý ở FE, server không biết | Gửi event log lên server khi phát hiện virtual camera |
| Mock GPS detected | Không thể detect trên web | Hiển thị cảnh báo chung: "Vui lòng tắt ứng dụng GPS giả" (nếu accuracy = 0) |
| Session hết thời gian điểm danh | Có `SESSION_EXPIRED` ErrorCode nhưng chưa có UI xử lý | Cần UI thông báo + redirect về dashboard |
| Đã điểm danh rồi | Có `ALREADY_CHECKED_IN` ErrorCode nhưng chưa có UI xử lý | Cần UI thông báo "Bạn đã điểm danh" + hiển thị kết quả cũ |
| Face chưa đăng ký | Có `FACE_NOT_REGISTERED` nhưng chưa có redirect logic | Cần auto-redirect đến `/student/face-register` |
| Rate limiting (429) | Map thành `SERVER_ERROR`, không có message riêng | Thêm `RATE_LIMITED` ErrorCode: "Bạn thao tác quá nhanh." |

---

## 5. Đề Xuất Cải Thiện (Theo Ưu Tiên)

### Cần làm ngay (khi kết nối Backend)

- [ ] Implement Xác thực Google Token (ID Token/Access Token) ở Backend bằng `google-auth-library` để chống tấn công Fake Token. Tuyệt đối không tin tưởng email gửi từ Frontend.
- [ ] Implement Next.js `middleware.ts` — RBAC check với `jose`
- [ ] Thêm `SPOOF_DETECTED` ErrorCode + UI message riêng biệt
- [ ] Thêm `RATE_LIMITED` ErrorCode + message
- [ ] Xử lý `FACE_NOT_REGISTERED` → auto-redirect `/student/face-register`
- [ ] Xử lý `ALREADY_CHECKED_IN` → hiển thị kết quả cũ
- [ ] Xử lý `SESSION_EXPIRED` → thông báo + redirect dashboard

### Nên làm (tăng cường bảo mật)

- [ ] Server-side GPS accuracy check (reject accuracy > 100m)
- [ ] Server-side audit logging (IP, user-agent, GPS accuracy, timestamps)
- [ ] Virtual camera event logging lên server
- [ ] CSP headers chống extension inject
- [ ] Request timestamp verification (reject drift > 30s)

### Tương lai (nâng cấp)

- [ ] Challenge-Response Liveness (nháy mắt, quay đầu ngẫu nhiên)
- [ ] Multi-frame capture (3-5 frame ngẫu nhiên)
- [ ] WebRTC fingerprint check (chống emulator)
- [ ] Native app wrapper (detect mock GPS, root/jailbreak)
