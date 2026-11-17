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
| Phát hiện kính râm | Luồng verify truyền bbox và landmarks vào bộ kiểm tra. Unit test dùng dữ liệu tổng hợp; ảnh cá nhân chỉ là fixture bổ sung ở máy có sẵn ảnh. | `ai-service/tests/test_occlusion_engine.py` |

Không giảm ngưỡng nhận diện hoặc thay đổi quyết định điểm danh chỉ để làm test xanh. Test ảnh kính râm cũ bỏ landmarks và dùng vùng mắt ước lượng theo bbox, khác dữ liệu của luồng verify. Fixture nay có tâm hai mắt được chú thích; nhánh bbox-only vẫn được test riêng bằng ảnh tổng hợp. Điều này **không khẳng định đã sửa độ chính xác của fallback trên mọi ảnh thực tế**.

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
