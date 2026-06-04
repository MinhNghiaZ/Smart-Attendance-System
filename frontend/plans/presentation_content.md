# Kịch Bản Thuyết Trình Đồ Án: Smart Attendance System

Tài liệu này được điều chỉnh đặc biệt cho **Hội đồng Bảo vệ Đồ án Đại học**. Trọng tâm nhấn mạnh vào: tính cấp thiết của đề tài, thiết kế hệ thống (System Design), ứng dụng AI, và cách giải quyết các bài toán hóc búa (Security/Anti-cheat).

---

## PHẦN 1: TỔNG QUAN ĐỀ TÀI (ĐẶT VẤN ĐỀ)

### Slide 1: Tiêu đề & Lời chào
*   **Visuals:**
    *   Tên trường / Khoa.
    *   Tên đề tài: "Nghiên cứu và Phát triển Hệ thống Điểm danh Thông minh ứng dụng Trí tuệ Nhân tạo".
    *   Tên sinh viên thực hiện & Giảng viên hướng dẫn.
*   **Speaker Notes:**
    > "Kính thưa Hội đồng, em xin trình bày đồ án tốt nghiệp với đề tài 'Nghiên cứu và Phát triển Hệ thống Điểm danh Thông minh ứng dụng AI'. Đồ án nhằm mục đích số hóa quy trình điểm danh học đường, đồng thời giải quyết triệt để các lỗ hổng gian lận trong môi trường thực tế."

### Slide 2: Tính cấp thiết của đề tài (Problem Statement)
*   **Visuals:**
    *   3 vấn đề cốt lõi:
        1. Tính thủ công: Mất 10-15 phút/tiết học để điểm danh truyền thống.
        2. Tính toàn vẹn dữ liệu: Khó khăn trong quản lý, lưu trữ và xuất báo cáo.
        3. **Lỗ hổng bảo mật (Trọng tâm):** Gian lận điểm danh hộ, sử dụng GPS giả (Mock Location), giả mạo hình ảnh (Spoofing/Virtual Camera).
*   **Speaker Notes:**
    > "Trong quá trình khảo sát, em nhận thấy các hệ thống điểm danh hiện tại, dù đã áp dụng công nghệ, vẫn tồn tại nhiều lỗ hổng lớn. Sinh viên có thể dễ dàng tải app Fake GPS để báo cáo sai vị trí, hoặc sử dụng ảnh in giấy, phần mềm camera ảo để qua mặt hệ thống nhận diện. Do đó, bài toán đặt ra không chỉ là 'nhận diện đúng khuôn mặt', mà phải là 'nhận diện đúng người thực, tại đúng vị trí'."

---

## PHẦN 2: THIẾT KẾ HỆ THỐNG VÀ CÔNG NGHỆ BỀ TẢNG

### Slide 3: Kiến trúc Hệ thống (System Architecture)
*   **Visuals:**
    *   Sơ đồ Kiến trúc Microservices/Modular:
        *   **Client (Next.js):** PWA, Client-side MediaPipe.
        *   **Core Backend (NestJS):** Business Logic, Auth (JWT), Database (PostgreSQL).
        *   **AI Service (FastAPI):** Python, ONNX Runtime, Models.
*   **Speaker Notes:**
    > "Về kiến trúc, hệ thống được thiết kế theo hướng phân tán để tối ưu hiệu năng. Frontend phát triển bằng Next.js theo hướng Mobile-first. Backend Core sử dụng NestJS xử lý logic nghiệp vụ. Đặc biệt, em tách riêng một AI Service bằng FastAPI (Python) để xử lý chuyên sâu các tác vụ Computer Vision, giúp hệ thống không bị thắt cổ chai khi có lượng truy cập đồng thời lớn."

### Slide 4: Quy trình Xử lý Nghiệp vụ (Check-in Flow)
*   **Visuals:**
    *   Sequence Diagram (Biểu đồ tuần tự) của quá trình điểm danh:
        `Browser -> Lấy GPS -> Check Virtual Camera -> MediaPipe Detect (Client) -> Gửi Raw Data -> Server Validate GPS -> AI Service Liveness -> AI Service Recognition -> Kết quả.`
*   **Speaker Notes:**
    > "Luồng xử lý được thiết kế khép kín. Từ trình duyệt, hệ thống thu thập GPS raw và kiểm tra phần cứng camera. MediaPipe xử lý realtime trên trình duyệt chỉ để lấy khung ảnh chứa khuôn mặt (giảm tải payload tải lên). Sau đó, dữ liệu thô được gửi về Backend để Server tự xác thực GPS, rồi chuyển ảnh qua AI Service để thực hiện chuỗi Liveness Check và Face Matching."

---

## PHẦN 3: ĐIỂM NHẤN KỸ THUẬT & GIẢI QUYẾT VẤN ĐỀ (CORE CONTRIBUTIONS)

### Slide 5: Chống Gian lận Vị trí (GPS Server-Side Validation)
*   **Visuals:**
    *   Minh họa: Client (Gửi tọa độ thô) -> Server (Thuật toán Haversine tính khoảng cách với Tọa độ lớp học lưu trong DB).
*   **Speaker Notes:**
    > "Để giải quyết bài toán Fake GPS qua DevTools của trình duyệt, em đã thiết kế lại luồng xác thực. Frontend hoàn toàn 'mù' về tọa độ phòng học. Việc tính toán khoảng cách theo công thức Haversine được thực hiện hoàn toàn trên Backend. Điều này triệt tiêu hoàn toàn khả năng can thiệp script từ phía client."

### Slide 6: Kỹ thuật Chặn Camera Ảo (Virtual Camera Guard)
*   **Visuals:**
    *   Đoạn code snippet minh họa hàm `enumerateDevices()` kết hợp quét stream label.
    *   Ảnh minh họa chặn OBS/ManyCam.
*   **Speaker Notes:**
    > "Với bài toán sinh viên sử dụng phần mềm Camera Ảo như OBS để truyền video ghi sẵn, em đã phát triển module Virtual Camera Guard chạy ở Frontend. Module này can thiệp vào WebRTC, quét nhãn thiết bị phần cứng để phát hiện các phần mềm giả lập phổ biến và chặn stream ngay ở tầng trình duyệt, trước cả khi gửi dữ liệu lên server."

### Slide 7: Tích hợp AI Chống Giả Mạo (Anti-Spoofing & Recognition)
*   **Visuals:**
    *   Sơ đồ Pipeline AI: `Input Image -> MiniFASNetV2 (Liveness) -> InsightFace (Matching)`.
    *   Hiển thị metric/độ chính xác của model (nếu có).
*   **Speaker Notes:**
    > "Chốt chặn bảo mật quan trọng nhất là AI. Nhận diện danh tính là chưa đủ, hệ thống phải biết đó là người sống (Liveness). Em đã tích hợp mô hình MiniFASNetV2 chạy trên nền ONNX Runtime để phân tích đặc trưng ảnh tĩnh, chống lại các cuộc tấn công bằng ảnh in giấy hoặc màn hình (2D Presentation Attack). Chỉ khi ảnh vượt qua bài test Liveness, mô hình InsightFace mới được kích hoạt để trích xuất 512-d vector và so khớp khuôn mặt."

---

## PHẦN 4: DEMO SẢN PHẨM (THỰC NGHIỆM)

### Slide 8: Demo Thực tế
*   **Visuals:**
    *   Màn hình điện thoại chiếu trực tiếp (hoặc video quay sẵn).
*   **Speaker Notes:**
    > "Kính mời Hội đồng xem phần Demo thực tế của hệ thống. Em sẽ demo 3 kịch bản: (1) Một luồng điểm danh hợp lệ bình thường chỉ mất 3 giây. (2) Luồng cố tình sử dụng GPS giả nằm ngoài bán kính lớp học. Và (3) Luồng cố tình giơ một bức ảnh in trước camera để thấy hệ thống AI từ chối như thế nào."
    > *(Thực hiện Demo)*

---

## PHẦN 5: KẾT LUẬN & HƯỚNG PHÁT TRIỂN

### Slide 9: Kết luận
*   **Visuals:**
    *   Đạt được các mục tiêu đề ra: Tự động hóa, Nhanh chóng, Chống gian lận đa lớp.
*   **Speaker Notes:**
    > "Nhìn chung, đồ án đã hoàn thành mục tiêu xây dựng một hệ thống điểm danh khép kín, giải quyết được bài toán UX (trải nghiệm người dùng) thông qua Web App, và quan trọng nhất là giải quyết bài toán bảo mật thông qua việc thiết kế kiến trúc chặt chẽ và ứng dụng AI."

### Slide 10: Hướng phát triển tương lai
*   **Visuals:**
    *   Tích hợp Challenge-Response Liveness (Chớp mắt, quay đầu) để chống Deepfake thời gian thực.
    *   Phát triển Native App để truy xuất sâu hơn vào OS, chống Mock Location.
*   **Speaker Notes:**
    > "Tuy nhiên hệ thống vẫn còn tiềm năng nâng cấp. Trong tương lai, hệ thống có thể tích hợp thuật toán Challenge-Response yêu cầu người dùng tương tác như chớp mắt để chống lại các cuộc tấn công bằng DeepFaceLive. Đồng thời, đóng gói dưới dạng Native App sẽ giúp kiểm soát triệt để vấn đề Fake GPS từ cấp độ hệ điều hành. Em xin cảm ơn Hội đồng đã lắng nghe."
