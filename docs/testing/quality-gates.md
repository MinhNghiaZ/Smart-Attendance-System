# Quy tắc và cổng kiểm tra chất lượng

## Quy tắc đang áp dụng

| Trường hợp | Hành vi chuẩn | Test bảo vệ |
|---|---|---|
| Form đăng nhập | Nhận username hoặc email dài 3–100 ký tự, mật khẩu ít nhất 6 ký tự. Đây là kiểm tra của form, không phải chính sách tạo tài khoản. Backend còn có giới hạn vận chuyển riêng (identifier 255, password 128). | `frontend/src/lib/__tests__/validators.test.ts` |
| GPS timeout / bị từ chối quyền | Đợi kết quả thu thập GPS; nếu không có thì không bịa tọa độ và không tự kết luận vắng mặt. Gửi ảnh lên backend, backend đánh giá network/face và cảnh báo GPS. | `frontend/src/lib/__tests__/checkin-gps.test.ts`, backend attendance processor tests |
| Lượt chụp bị hủy / component unmount | Không tiếp tục gửi yêu cầu đang đợi GPS. | `checkin-gps.test.ts` |
| Thử lại | Lấy GPS mới; nếu có tọa độ thì gửi tọa độ mới. | `checkin-gps.test.ts` |
| Lỗi camera | Phân loại permission/hardware/busy/unknown, có nội dung VI/EN hướng dẫn xử lý. | `camera-guards.test.ts` |
| Lỗi chụp/gửi | Hiện inline, dừng tự chụp, không gọi toast toàn cục. | `checkin-camera-error.test.tsx`, `checkin-inline-errors.test.ts` |
| 3/3, 2/3, 1/3 | Hiển thị bản tóm tắt do server trả về; không dùng số bước đạt để tự quyết định có mặt/vắng. | Attendance processor/relay/SSE/polling tests và Playwright |


Không giảm ngưỡng nhận diện hoặc thay đổi quyết định điểm danh chỉ để làm test xanh.

## Ngưỡng khẩu trang hiện tại (2026-11-18)

- Đăng ký qua BiometricsService: chặn khi `maskScore >= MASK_THRESHOLD_REGISTER` (mặc định `0.95`).
- Đăng ký tự động / đăng ký lại trong AttendanceProcessor: chặn khi `maskScore >= 0.95` (cố định).
- Điểm danh thông thường: khi nhận diện không khớp và `maskScore >= MASK_THRESHOLD_CHECKIN` (mặc định `0.95`), trả lý do `MASK_DETECTED`. Nếu nhận diện khớp và liveness đạt thì không chặn riêng vì điểm khẩu trang.
- AI service: khi liveness thất bại và `mask_score >= 0.95` (cố định), ưu tiên lỗi `MASK_DETECTED`; thấp hơn trả `SPOOF_DETECTED`.
- `MASK_DETECTION_ENABLED` mặc định `true`; khi tắt, AI trả điểm khẩu trang `0.0`.
- Kiểm tra kính râm đã gỡ khỏi AI, backend và frontend. Test verify dùng vùng mắt tối để bảo vệ luồng liveness và hợp đồng phản hồi hiện tại.

## Tự chốt vắng sau hạn điểm danh (2026-11-18)

- `AttendanceFinalizationJob` chạy mỗi phút, dùng khóa Redis có heartbeat để tránh nhiều instance chạy đồng thời.
- Hạn là giờ bắt đầu buổi học theo UTC+7 + `maxLateMinutes` (ưu tiên buổi học → lớp → mặc định 30 phút). Giữ mở toàn bộ phút cuối giống API submit; ví dụ hạn 08:00 thì bắt đầu xét hết hạn lúc 08:01.
- Tạo bản ghi `absent` cho sinh viên chưa gửi điểm danh; chuyển bản ghi `pending` đủ điều kiện sang `absent`. Gắn note `CHECKIN_EXPIRED`, hiển thị tag **Hết giờ điểm danh** trên bảng và bản xuất Excel.
- Giữ nguyên `present`, `late`, `excused`, `absent`, bản ghi `MANUAL` và lượt chờ duyệt khuôn mặt. Lượt vừa gửi chờ tối thiểu 2 phút để AI xử lý. Không tự tạo vắng cho sinh viên tham gia lớp sau hạn điểm danh.
- Bảo toàn lý do xác thực thất bại, ảnh và verification summary. Bản ghi không hề check-in không được gán phương thức hoặc thời điểm check-in giả.
- Mỗi buổi dùng transaction Serializable, kiểm tra lại lịch và cập nhật có điều kiện; lỗi/conflict được ghi log và thử lại ở lần cron tiếp theo. Chạy bù cả các buổi cũ khi backend hoạt động trở lại; buổi hủy được bỏ qua.
- Bảng giảng viên/admin đang mở tự tải lại mỗi phút khi còn bản ghi pending; không cần gửi điểm danh mới để thấy kết quả chốt.
- Unit tests: `attendance-expiry.util.spec.ts`, `attendance-finalization.job.spec.ts`, `attendanceBadges.test.ts`. Chưa xác minh cron với PostgreSQL/Redis thật trong phiên này vì Docker daemon không chạy.

## Chỉnh tay điểm danh và giữ lại tag lỗi cũ (2026-11-18)

- `overrideSingleAttendance` và `batchOverrideAttendance` không ghi đè `attendance.note`, giữ nguyên mã/tag lỗi lịch sử trong `note` và `verification_summary`, lưu lý do chỉnh tay vào `payload_details` của `audit_log` (`ATTENDANCE_OVERRIDE` / `ATTENDANCE_BATCH_OVERRIDE`), và ghi đúng trạng thái giảng viên/admin chọn (`present`, `late`, `absent`, `excused`).
- Luồng realtime SSE (`AttendanceRealtimeService` và bảng giảng viên `AttendanceTable`) phát và áp dụng nguyên trạng thái đã chọn cùng `note` hiện có, đồng thời cập nhật lại toàn bộ bộ đếm trạng thái trên bảng mà không phát `face-reregister-pending` cho bản ghi `MANUAL`.
- `resolveVerificationSummary` giữ `verificationSummary` đã lưu cho bản ghi `MANUAL`; phía frontend vẫn hiển thị các `noteBadges` lỗi lịch sử trên bảng và khi xuất Excel/PDF trong khi giữ `stepBadge`/`faceBadge`/`gpsBadge` ở trạng thái rỗng.
- Bản ghi có `checkInMethod === 'MANUAL'` không được đưa vào `getPendingFaceReviews`, bị từ chối ở `approveFaceReview`/`rejectFaceReview`, không mở nút duyệt khuôn mặt (`isPendingFaceReviewRecord` trả `false`), và được lọc khỏi hàng đợi duyệt trên UI qua `filterActiveFaceReviewQueue`.
- Unit tests: `attendance.service.spec.ts`, `attendance-realtime.service.spec.ts`, `verification-summary.util.spec.ts`, `attendanceBadges.test.ts`.

## CI

`.github/workflows/ci.yml` chạy khi push lên main, mở/cập nhật PR, hoặc chạy thủ công:

1. Backend: `npm ci`, toàn bộ Jest unit tests, Nest build.
2. Frontend: `npm ci`, toàn bộ Vitest, Next production build (bao gồm kiểm tra TypeScript).
3. Check-in browser regression: cài Chrome và chạy hai suite fixture camera/result; lưu report/ảnh dưới dạng artifact 7 ngày, không commit ảnh vào Git.
4. AI: Python 3.13, dependency test riêng được pin, unittest discovery. Hai model ONNX dùng bản đã commit; không tải InsightFace hoặc dữ liệu sinh trắc riêng.

Không dùng `continue-on-error` hay retry để che test lỗi. Các job chỉ có quyền đọc repo và không dùng secret production. Unit test AI có mock InsightFace: kết quả CI không phải báo cáo độ chính xác AI.

Ba test ảnh cục bộ có thể skip trên GitHub vì `ai-service/data/` không nằm trong Git. Test tổng hợp, kiểm tra API, bảo mật và ONNX vẫn chạy. Không upload ảnh cá nhân để làm CI giống máy phát triển.

E2E dùng DB/Redis thật (`backend/test`, `full-roles-ui.spec.ts`, simulation capture) cần môi trường seed riêng và chưa thuộc workflow này. Full-repo lint chưa là điều kiện CI; build/typecheck và toàn bộ unit test là cổng bắt buộc hiện tại. Không đồng nhất “CI xanh” với coverage 80%, kiểm thử tải hay xác nhận triển khai production.

Sau khi workflow được push và chạy trên GitHub, cấu hình branch protection cho main để yêu cầu bốn job này trước khi merge. File YAML tự nó không bật branch protection.

## Chạy tại máy phát triển

Backend (thư mục backend): `node node_modules/jest/bin/jest.js --runInBand` và `npm run build`.

Frontend (thư mục frontend): `npm test`, `npm run build`, rồi `npx playwright test e2e/checkin-result.visual.spec.ts e2e/checkin-camera.visual.spec.ts`. Chạy build trước các fixture tạo route tạm để tránh kiểu route cache cũ.

AI (virtual environment riêng, thư mục ai-service): `python -m pip install -r requirements-test.txt`, `python -m unittest discover -s tests -v`. Test dependency riêng không thay thế `requirements.txt` của production.
