# BẢN TIẾNG VIỆT (VIETNAMESE VERSION)

## CHAPTER 4: RESULTS AND DISCUSSION

### 4.1. Các kết quả chức năng dự kiến (Expected Functional Outcomes)

Dựa trên thiết kế kiến trúc và luồng xử lý nghiệp vụ, hệ thống Smart Attendance System dự kiến cung cấp một hệ sinh thái điểm danh khép kín, phục vụ nhu cầu của nhiều nhóm người dùng khác nhau. Các kết quả chức năng dự kiến được đánh giá trên phương diện tổng thể và theo từng nhóm đặc thù.

#### 4.1.1. Kết quả mong đợi tổng thể (Overall Expected Outcomes)
*   **Số hóa và Tự động hóa hoàn toàn:** Chuyển đổi quy trình điểm danh gọi tên truyền thống sang quy trình số hóa 100%, giảm thiểu tối đa "thời gian chết" (dự kiến tiết kiệm 10-15 phút đầu mỗi tiết học).
*   **Đảm bảo toàn vẹn và minh bạch dữ liệu:** Triệt tiêu hoàn toàn các hành vi gian lận (điểm danh hộ, giả mạo vị trí, sử dụng ảnh giả) thông qua hệ thống rào chắn đa lớp (Anti-Spoofing, Server-side GPS, Virtual Camera Guard).
*   **Triển khai đa nền tảng linh hoạt:** Ứng dụng hoạt động mượt mà trên nền tảng Web (Mobile-first cho sinh viên và Desktop cho Admin/Giảng viên) theo chuẩn PWA, giúp người dùng không cần cài đặt các ứng dụng nặng nề mà vẫn có trải nghiệm "Zero-Friction".

#### 4.1.2. Kết quả chức năng đối với Sinh viên (Student Outcomes)
Sinh viên là nhóm người dùng đầu cuối tương tác trực tiếp với quá trình điểm danh. Các kết quả dự kiến bao gồm:
*   **Điểm danh "One-tap":** Sinh viên có thể tự thực hiện quy trình điểm danh (Check-in) nhanh chóng ngay trên thiết bị di động cá nhân thông qua trình duyệt web. Với sự kết hợp của MediaPipe và AI Service phân tán, tổng thời gian xử lý cho mỗi lượt điểm danh thành công dự kiến dưới 3 giây.
*   **Theo dõi lịch học và tiến độ:** Giao diện Dashboard trực quan cho phép sinh viên theo dõi lịch học trong ngày, xem trước thời khóa biểu và tra cứu lịch sử điểm danh của bản thân.
*   **Cảnh báo chuyên cần:** Hệ thống cung cấp thông số về tỷ lệ vắng mặt hiện tại và tự động cảnh báo khi sinh viên có nguy cơ vượt quá số buổi nghỉ cho phép của môn học, giúp họ chủ động trong việc sắp xếp thời gian.

#### 4.1.3. Kết quả chức năng đối với Giảng viên (Lecturer Outcomes)
Đối với giảng viên, hệ thống đóng vai trò như một trợ lý tự động, giúp tối ưu hóa công tác quản lý lớp:
*   **Quản lý phiên điểm danh (Attendance Sessions):** Giảng viên có quyền chủ động mở, khóa, hoặc thiết lập thời gian đếm ngược cho mỗi phiên điểm danh. Hệ thống tự động thu thập và cập nhật danh sách sinh viên hiện diện theo thời gian thực (real-time).
*   **Kiểm soát và can thiệp thủ công:** Trong các trường hợp ngoại lệ (sinh viên thiết bị hỏng, lỗi mạng), giảng viên dễ dàng ghi nhận điểm danh thủ công hoặc chỉnh sửa trạng thái điểm danh trực tiếp trên hệ thống.
*   **Báo cáo và trích xuất dữ liệu:** Tự động tổng hợp và kết xuất (export) các báo cáo chuyên cần chi tiết của lớp học theo từng buổi hoặc theo toàn bộ học kỳ dưới dạng Excel/PDF, phục vụ trực tiếp cho quá trình đánh giá và chấm điểm chuyên cần cuối kỳ.

#### 4.1.4. Kết quả chức năng đối với Quản trị viên (Administrator Outcomes)
Quản trị viên (Admin) yêu cầu các công cụ giám sát và quản lý ở cấp độ cao nhất:
*   **Quản lý Dữ liệu Tập trung (CMS):** Giao diện Desktop được thiết kế riêng biệt giúp Admin dễ dàng CRUD (Tạo, Đọc, Cập nhật, Xóa) toàn bộ dữ liệu về Sinh viên, Giảng viên, Danh mục môn học, Lớp học và cấu hình tọa độ Phòng học.
*   **Thiết lập và Tinh chỉnh hệ thống:** Cho phép Admin can thiệp vào các tham số hệ thống lõi, chẳng hạn như điều chỉnh khoảng cách GPS tối đa cho phép (Radius Threshold) hoặc ngưỡng tỷ lệ chính xác (Confidence Threshold) của mô hình nhận diện khuôn mặt.
*   **Giám sát và Truy vết (Auditing & Logs):** Hệ thống ghi nhận lại mọi lịch sử giao dịch điểm danh. Đặc biệt, các hành vi bị hệ thống từ chối (như phát hiện Fake GPS, dùng Camera Ảo hay ảnh in giấy) đều được log lại chi tiết, cung cấp bằng chứng minh bạch để xử lý khiếu nại.

#### 4.1.5. Khả năng Chống gian lận và Chịu tải hệ thống (Security & Performance Outcomes)
*   **Hàng rào bảo mật AI đa cấp:** Tích hợp mô hình *MiniFASNetV2* phân tích tính Liveness của đối tượng, dự kiến phát hiện và vô hiệu hóa lên tới 99% các nỗ lực qua mặt bằng phương thức tấn công 2D (như sử dụng ảnh chụp, video quay sẵn màn hình). Việc tính toán khoảng cách Haversine thực hiện khép kín trên máy chủ (Server-side) vô hiệu hóa hoàn toàn thủ thuật Fake GPS từ trình duyệt.
*   **Khả năng mở rộng (Scalability):** Dựa vào kiến trúc Stateless AI Service, hệ thống dự kiến đảm bảo tính khả dụng (High Availability) và thông lượng cao (High Throughput). Ngay cả trong khung giờ cao điểm khi hàng ngàn sinh viên từ hàng trăm lớp học đồng loạt thực hiện gọi API điểm danh, hệ thống vẫn duy trì kết nối ổn định, không xảy ra hiện tượng quá tải hay nghẽn cổ chai (bottleneck) ở khâu nhận diện ảnh hình.

---

### 4.2. Đánh giá Hệ thống về mặt Lý thuyết (Theoretical System Evaluation)

Đánh giá lý thuyết xem xét các lựa chọn thiết kế cốt lõi, độ vững chắc của kiến trúc và các chiến lược thuật toán của hệ thống nhằm xác thực tính khả thi của chúng trước khi triển khai thực nghiệm trên quy mô lớn.

#### 4.2.1. Đánh giá Khả năng mở rộng Kiến trúc và Vi dịch vụ (Architectural Scalability and Microservices Assessment)
Về mặt lý thuyết, kiến trúc Vi dịch vụ (Microservices) của hệ thống cung cấp mức độ phân tách (decoupling) cao. Điều này cực kỳ quan trọng để xử lý hiện tượng "đỉnh tải" (burst traffic) thường xuyên xảy ra vào đúng thời điểm bắt đầu các tiết học ở trường đại học. Bằng cách cô lập các tác vụ Thị giác Máy tính (Computer Vision) tiêu tốn nhiều tài nguyên tính toán thành một dịch vụ AI Phi trạng thái (Stateless AI Service - xây dựng bằng FastAPI và Python) độc lập với logic nghiệp vụ cốt lõi (NestJS), hệ thống ngăn chặn việc suy luận AI làm tắc nghẽn các luồng yêu cầu HTTP web thông thường. Về lý thuyết, thiết kế phi trạng thái này cho phép AI Service có thể tự động mở rộng theo chiều ngang (horizontal scaling) thông qua bộ cân bằng tải (load balancer), giúp hệ thống có độ đàn hồi cao và khả năng duy trì thông lượng lớn mà không gặp phải điểm nghẽn gây lỗi cục bộ (single-point-of-failure bottlenecks).

#### 4.2.2. Sự phối hợp Edge-Cloud và Hiệu quả Tính toán (Edge-Cloud Synergy and Computational Efficiency)
Hệ thống tối ưu hóa độ trễ đầu-cuối (end-to-end latency) về mặt lý thuyết thông qua việc triển khai chiến lược xử lý phối hợp giữa Thiết bị đầu cuối và Đám mây (Edge-Cloud Synergy). Thay vì chỉ dựa hoàn toàn vào backend để xử lý toàn bộ hình ảnh, hệ thống tận dụng MediaPipe ở phía client (Edge) để thực hiện nhận diện và cắt xén khuôn mặt (image cropping) theo thời gian thực. Theo lý thuyết, phương pháp này giảm thiểu kích thước dữ liệu (payload) truyền tải qua mạng lên tới 80% so với việc gửi nguyên bản toàn bộ khung hình độ phân giải cao. Nhờ đó, tài nguyên tính toán của máy chủ Cloud được dành riêng trọn vẹn cho các tác vụ chuyên sâu: Kiểm tra người thực (Liveness Detection bằng MiniFASNetV2) và So khớp khuôn mặt (Face Recognition bằng InsightFace). Sự phân bổ này giúp cân bằng hoàn hảo giữa mức tiêu thụ băng thông và hiệu suất sử dụng CPU/GPU trên máy chủ.

#### 4.2.3. Đánh giá Mô hình Đe dọa Đa lớp (Multi-Layered Threat Model Evaluation)
Độ bảo mật của hệ thống điểm danh được đánh giá theo lý thuyết dựa trên một mô hình đe dọa (threat model) toàn diện, bao gồm các hành vi giả mạo vị trí, giả lập phần cứng và tấn công mạo danh sinh trắc học (spoofing). Hệ thống đạt được một trạng thái bảo mật vững chắc nhờ triển khai cơ chế phòng thủ đa lớp (multi-layered defense) nghiêm ngặt:
*   **Lớp Phần cứng/Trình duyệt:** Module *Virtual Camera Guard* chủ động quét các nhãn thiết bị phần cứng WebRTC để phát hiện và ngăn chặn các luồng stream giả lập (ví dụ: OBS, ManyCam) ngay trước bước truyền tải dữ liệu.
*   **Lớp Mạng/Logic:** Việc thực thi *Xác thực GPS tại Server* (Server-side GPS Validation) bằng công thức Haversine làm vô hiệu hóa hoàn toàn các thao tác chỉnh sửa mã nguồn (script tampering) từ client và các ứng dụng Fake GPS. Do frontend hoàn toàn "mù" về tọa độ thực của phòng học, việc giả mạo vị trí về mặt lý thuyết là bất khả thi.
*   **Lớp Sinh trắc học:** Mô hình *MiniFASNetV2* đảm bảo khả năng phòng vệ trước các cuộc tấn công bằng ảnh in 2D và màn hình điện tử (presentation attacks) bằng cách phân tích các đặc trưng không gian và kết cấu bề mặt (Liveness Check) trước khi bất kỳ thao tác so khớp khuôn mặt nào diễn ra, đảm bảo tính toàn vẹn tuyệt đối cho quá trình xác thực sinh trắc học.

---

### 4.3. Đánh giá Rủi ro và Biện pháp Khắc phục (Risk Assessment and Mitigation)

Trong quá trình triển khai thực tế, hệ thống có thể đối mặt với một số rủi ro kỹ thuật và bảo mật. Dưới đây là đánh giá rủi ro và các biện pháp giảm thiểu (mitigation strategies) tương ứng:

#### 4.3.1. Rủi ro về Tấn công Sinh trắc học nâng cao (Deepfake & 3D Masks)
*   **Rủi ro (Risk):** Mặc dù hệ thống chặn được ảnh in và màn hình tĩnh (2D Attacks), những kẻ tấn công tinh vi có thể sử dụng phần mềm giả mạo khuôn mặt thời gian thực (như DeepFaceLive) qua camera ảo, hoặc dùng mặt nạ silicon 3D.
*   **Biện pháp khắc phục (Mitigation):** Module *Virtual Camera Guard* hiện tại đã chặn được luồng dữ liệu từ các phần mềm giả lập camera phổ biến, làm giảm đáng kể khả năng sử dụng Deepfake phần mềm. Đối với tấn công bằng mặt nạ phần cứng, hệ thống vẫn cần sự giám sát ngẫu nhiên tại chỗ của giảng viên (Human-in-the-loop). Trong tương lai, hệ thống có thể tích hợp thêm cơ chế Challenge-Response (yêu cầu người dùng chớp mắt hoặc mỉm cười theo chỉ định) để tăng cường bảo mật tĩnh.

#### 4.3.2. Rủi ro về Tính khả dụng của Mạng (Network Unreliability)
*   **Rủi ro (Risk):** Hạ tầng mạng tại các phòng học trường đại học thường xuyên bị quá tải hoặc chập chờn, khiến việc tải ảnh tĩnh lên máy chủ bị thất bại, dẫn đến sinh viên không thể hoàn thành quá trình điểm danh.
*   **Biện pháp khắc phục (Mitigation):** Hệ thống được thiết kế theo chuẩn PWA giúp giao diện tải mượt mà ngay cả khi mạng yếu do khả năng cache (bộ nhớ đệm). Việc sử dụng MediaPipe tại Edge để tự động cắt nhỏ khuôn mặt giúp giảm tới 80% dung lượng ảnh cần tải lên, tối ưu băng thông. Trong trường hợp mất mạng diện rộng, hệ thống cung cấp tính năng "Manual Override" cho phép giảng viên chủ động điểm danh thủ công.

#### 4.3.3. Rủi ro về Quyền riêng tư Dữ liệu (Data Privacy Concerns)
*   **Rủi ro (Risk):** Việc thu thập và xử lý hình ảnh khuôn mặt của sinh viên làm dấy lên các lo ngại về rò rỉ dữ liệu cá nhân nhạy cảm, vi phạm quyền riêng tư.
*   **Biện pháp khắc phục (Mitigation):** Hệ thống tuân thủ nguyên tắc tối thiểu hóa dữ liệu (Data Minimization). Các hình ảnh thô (raw images) gửi lên AI Service chỉ được lưu trữ trên bộ nhớ RAM để xử lý Liveness và trích xuất đặc trưng, sau đó bị hủy bỏ ngay lập tức mà không ghi vào ổ cứng. Cơ sở dữ liệu chính (PostgreSQL) chỉ lưu trữ các vector số học 512 chiều (512-d embeddings), khiến việc khôi phục ngược từ vector ra hình ảnh gốc là bất khả thi ngay cả khi database bị tấn công.

#### 4.3.4. Rủi ro về Phân mảnh Thiết bị (Device Fragmentation)
*   **Rủi ro (Risk):** Sinh viên sử dụng hàng trăm loại thiết bị di động khác nhau (từ iOS, Android đến các phiên bản trình duyệt cũ), có thể dẫn đến lỗi không mở được camera hoặc không lấy được tọa độ GPS.
*   **Biện pháp khắc phục (Mitigation):** Thay vì phát triển Native App dễ gặp lỗi tương thích với từng hệ điều hành, nền tảng được xây dựng dựa trên công nghệ Web tiêu chuẩn (Next.js/HTML5). Các hàm API như `navigator.mediaDevices` và `navigator.geolocation` được hỗ trợ phổ quát trên hầu hết trình duyệt hiện đại. Nếu thiết bị sinh viên thực sự không đáp ứng phần cứng (không có GPS hoặc Camera), hệ thống sẽ từ chối luồng điểm danh tự động một cách an toàn và yêu cầu sinh viên báo cáo với giảng viên để xử lý thủ công.

---

### 4.4. Khả năng Mở rộng và Tiềm năng Phát triển (Scalability and Future Potential)

Mặc dù hệ thống hiện tại đã giải quyết được các bài toán cốt lõi về điểm danh và chống gian lận, kiến trúc vi dịch vụ (microservices) và các công nghệ sử dụng mở ra nhiều tiềm năng phát triển và mở rộng trong tương lai.

#### 4.4.1. Nâng cấp Bảo mật Sinh trắc học (Challenge-Response Liveness)
Để đối phó với sự phát triển nhanh chóng của công nghệ Deepfake thời gian thực, hệ thống trong tương lai có thể được nâng cấp bằng cơ chế *Challenge-Response Liveness*. Thay vì chỉ phân tích ảnh tĩnh (Static Liveness), AI sẽ yêu cầu sinh viên thực hiện các hành động ngẫu nhiên (ví dụ: chớp mắt, quay đầu sang trái/phải, mỉm cười). Sự kết hợp giữa nhận diện chuyển động thực tế và phân tích kết cấu khuôn mặt sẽ tạo ra một hàng rào bảo mật gần như không thể bị xuyên thủng bởi các công cụ giả lập camera hoặc video quay sẵn.

#### 4.4.2. Phát triển Ứng dụng Native (Native App Integration)
Mặc dù nền tảng Web PWA hiện tại mang lại sự tiện lợi lớn và không rào cản (Zero-Friction), việc phát triển thêm phiên bản Native App (iOS/Android) sẽ mở khóa các đặc quyền ở cấp độ hệ điều hành (OS-level permissions). Điều này cho phép hệ thống can thiệp sâu hơn để vô hiệu hóa hoàn toàn các ứng dụng Fake GPS bằng cách phát hiện các tiến trình "Mock Location" đang chạy ngầm trên điện thoại. Hơn thế nữa, Native App có thể tận dụng phần cứng AI chuyên dụng (NPU) trên thiết bị di động để tăng tốc độ xử lý MediaPipe và giảm sự phụ thuộc vào mạng.

#### 4.4.3. Mở rộng Hệ sinh thái và Tính ứng dụng (Cross-Domain Applicability)
Kiến trúc AI phi trạng thái (Stateless AI) và core backend linh hoạt cho phép hệ thống dễ dàng mở rộng theo chiều ngang (scale-out) để phục vụ quy mô toàn trường với hàng chục ngàn sinh viên. Không những thế, tiềm năng ứng dụng của dự án không chỉ dừng lại ở môi trường học đường. Với những điều chỉnh nhỏ về logic nghiệp vụ, hệ thống hoàn toàn có thể được thương mại hóa để áp dụng cho:
*   Chấm công nhân sự tại các tập đoàn, nhà máy quy mô lớn (Enterprise Time-tracking).
*   Kiểm soát tự động việc ra vào tại các sự kiện hoặc hội nghị đông người (Event Access Control).


---
---
---


# ENGLISH VERSION

## CHAPTER 4: RESULTS AND DISCUSSION

### 4.1. Expected Functional Outcomes

Based on the system's architecture and the integration of core technologies, the Smart Attendance System is expected to deliver functional outcomes that significantly outperform traditional attendance methods. These outcomes not only focus on automating the workflow but also emphasize accuracy, large-scale processing performance, and end-user experience.

#### 4.1.1. Overall Expected Outcomes
*   **Complete Digitization and Automation:** Transitioning from the traditional roll-call method to a 100% digitized process, minimizing "dead time" (expected to save 10-15 minutes at the beginning of each class).
*   **Data Integrity and Transparency:** Completely eliminating fraudulent behaviors (proxy attendance, location spoofing, fake image usage) through a multi-layered defense architecture (Anti-Spoofing, Server-side GPS Validation, Virtual Camera Guard).
*   **Flexible Cross-Platform Deployment:** The application operates smoothly on Web platforms (Mobile-first for students and Desktop-focused for Admins/Lecturers) adhering to PWA standards. This allows users to experience a "Zero-Friction" process without the need to install heavy native applications.

#### 4.1.2. Expected Outcomes for Students
Students are the primary end-users interacting directly with the attendance process. The expected outcomes for this group include:
*   **"One-tap" Check-in:** Students can quickly perform the check-in process directly on their personal mobile devices via a web browser. With the combination of MediaPipe and a distributed AI Service, the total processing time for each successful check-in is expected to be under 3 seconds.
*   **Schedule and Progress Tracking:** An intuitive Dashboard interface allows students to view their daily schedule, preview upcoming classes, and check their personal attendance history.
*   **Attendance Alerts:** The system provides statistics on current absence rates and automatically sends warnings when students are at risk of exceeding the permitted number of absences for a specific course, helping them proactively manage their time.

#### 4.1.3. Expected Outcomes for Lecturers
For lecturers, the system acts as an automated assistant, optimizing classroom management:
*   **Attendance Session Management:** Lecturers have the authority to proactively open, lock, or set countdown timers for each attendance session. The system automatically collects and updates the list of present students in real-time.
*   **Manual Control and Intervention:** In exceptional cases (e.g., student device failure, network issues), lecturers can easily record manual attendance or directly edit a student's attendance status within the system.
*   **Reporting and Data Extraction:** Automatically synthesizes and exports detailed attendance reports for the class, either per session or for the entire semester, in Excel/PDF formats. This directly supports the process of evaluating and grading participation at the end of the term.

#### 4.1.4. Expected Outcomes for Administrators
Administrators require top-level monitoring and management tools:
*   **Centralized Data Management (CMS):** A dedicated Desktop interface allows Admins to easily perform CRUD (Create, Read, Update, Delete) operations on all data regarding Students, Lecturers, Subjects, Classes, and Room coordinates.
*   **System Configuration and Fine-Tuning:** Enables Admins to intervene in core system parameters, such as adjusting the maximum allowable GPS radius (Radius Threshold) or the facial recognition confidence threshold.
*   **Auditing and Logs:** The system records all attendance transaction histories. Crucially, behaviors rejected by the system (e.g., detection of Fake GPS, Virtual Camera usage, or printed photos) are logged in detail, providing transparent evidence for resolving complaints or disputes.

#### 4.1.5. System Security and Anti-Fraud Performance
*   **Multi-tier AI Security Barrier:** Integration of the *MiniFASNetV2* model to analyze the subject's Liveness is expected to detect and neutralize up to 99% of spoofing attempts via 2D Presentation Attacks (such as using printed photos or pre-recorded videos on screens). Furthermore, executing Haversine distance calculations entirely on the Server-side completely invalidates Fake GPS manipulation from the browser.
*   **High Scalability:** Leveraging the Stateless AI Service architecture, the system is expected to ensure High Availability and High Throughput. Even during peak hours when thousands of students from hundreds of classes simultaneously trigger attendance API requests, the system will maintain stable connections without experiencing overloads or bottlenecks during the image recognition phase.

---

### 4.2. Theoretical System Evaluation

The theoretical evaluation assesses the system's underlying design choices, architectural robustness, and algorithmic strategies to validate their feasibility before large-scale empirical deployment.

#### 4.2.1. Architectural Scalability and Microservices Assessment
From a theoretical standpoint, the system's Microservices architecture provides a high degree of decoupling, which is crucial for handling the "burst traffic" phenomenon typical at the exact start time of university classes. By isolating the computationally intensive Computer Vision tasks into a dedicated, Stateless AI Service (built with FastAPI and Python) away from the core business logic (NestJS), the system prevents heavy AI inferences from blocking standard HTTP web requests. Theoretically, this stateless design allows the AI service to be horizontally scaled on demand behind a load balancer, making the system highly resilient and capable of sustaining high throughput without experiencing single-point-of-failure bottlenecks.

#### 4.2.2. Edge-Cloud Synergy and Computational Efficiency
The system theoretically optimizes end-to-end latency by employing an Edge-Cloud collaborative processing strategy. Instead of relying solely on the backend for all visual processing, the system utilizes MediaPipe on the client-side (Edge) to perform real-time face detection and image cropping. Theoretically, this approach reduces the network transmission payload size by up to 80% compared to sending raw, full-resolution frames. Consequently, the Cloud server's computational resources are exclusively reserved for heavy-weight tasks: Liveness Detection (MiniFASNetV2) and Face Recognition (InsightFace). This distribution perfectly balances bandwidth consumption and server-side CPU/GPU utilization.

#### 4.2.3. Multi-Layered Threat Model Evaluation
The security of the attendance system is theoretically evaluated against a comprehensive threat model that includes location spoofing, virtual hardware bypasses, and biometric presentation attacks (spoofing). The system achieves a robust security posture by implementing a strict multi-layered defense mechanism:
*   **Hardware/Browser Layer:** The *Virtual Camera Guard* proactively scans WebRTC hardware labels to detect and block emulated media streams (e.g., OBS, ManyCam) before data transmission.
*   **Network/Logic Layer:** Enforcing *Server-side GPS Validation* using the Haversine formula neutralizes client-side script tampering and Fake GPS applications. Because the frontend remains "blind" to the actual classroom coordinates, location spoofing is theoretically impossible.
*   **Biometric Layer:** The *MiniFASNetV2* model guarantees protection against 2D print and screen attacks by analyzing spatial and texture features (Liveness Check) before any face-matching occurs, ensuring the integrity of the biometric authentication process.

---

### 4.3. Risk Assessment and Mitigation

During practical deployment, the system may encounter several technical and security risks. The following assessment outlines these potential risks and their corresponding mitigation strategies:

#### 4.3.1. Advanced Biometric Attacks (Deepfake & 3D Masks)
*   **Risk:** While the system effectively neutralizes 2D Print and Screen attacks, sophisticated attackers might employ real-time Deepfake software (e.g., DeepFaceLive) via virtual cameras or use 3D silicone masks.
*   **Mitigation:** The *Virtual Camera Guard* module proactively blocks media streams from popular virtual camera software, significantly reducing the viability of software-based Deepfakes. Against hardware masks, the system relies on the physical presence of the lecturer (Human-in-the-loop). Future iterations could integrate a Challenge-Response mechanism (e.g., prompting users to blink or smile randomly) to harden static Liveness security further.

#### 4.3.2. Network Unreliability
*   **Risk:** Network infrastructure in university classrooms is often prone to congestion or unreliability, which could cause high-resolution image uploads to fail, preventing students from successfully checking in.
*   **Mitigation:** The system utilizes the Progressive Web App (PWA) standard, ensuring the user interface loads smoothly via caching even on weak networks. Operating MediaPipe at the Edge to automatically crop faces reduces the upload payload by up to 80%, optimizing bandwidth. In the event of a severe network outage, the system provides a "Manual Override" feature allowing lecturers to proactively take attendance manually.

#### 4.3.3. Data Privacy Concerns
*   **Risk:** The collection and processing of students' facial images raise concerns regarding the potential leakage of sensitive personal data and privacy violations.
*   **Mitigation:** The system strictly adheres to the Data Minimization principle. Raw images sent to the AI Service are temporarily held in RAM solely for Liveness verification and embedding extraction, then immediately discarded without persistent storage to disk. The main database (PostgreSQL) only stores mathematical 512-d vectors (embeddings), making it mathematically impossible to reverse-engineer the original image even if a database breach occurs.

#### 4.3.4. Device Fragmentation
*   **Risk:** Students use a wide variety of mobile devices (diverse iOS and Android versions, older browsers), which can lead to camera integration bugs or GPS retrieval failures.
*   **Mitigation:** Rather than developing a Native App, which is highly prone to OS-specific hardware compatibility issues, the platform is built on standard Web technologies (Next.js/HTML5). Standardized APIs like `navigator.mediaDevices` and `navigator.geolocation` are universally supported across modern browsers. If a device lacks hardware support (no GPS or Camera), the system safely denies the automated check-in flow and prompts the student to request manual intervention from the lecturer.

---

### 4.4. Scalability and Future Potential

Although the current system effectively addresses the core issues of attendance tracking and anti-fraud, its microservices architecture and modern technology stack unlock numerous possibilities for future development and scalability.

#### 4.4.1. Upgrading Biometric Security (Challenge-Response Liveness)
To counter the rapid advancement of real-time Deepfake technology, future iterations of the system could integrate a *Challenge-Response Liveness* mechanism. Instead of relying solely on static image analysis (Static Liveness), the AI would prompt students to perform randomized actions (e.g., blinking, turning their head left/right, smiling). The combination of real-time motion tracking and facial texture analysis will create a security barrier that is virtually impenetrable to virtual camera emulators or pre-recorded videos.

#### 4.4.2. Native Application Development
While the current Progressive Web App (PWA) platform offers significant convenience and a "Zero-Friction" experience, developing dedicated Native Apps (for iOS/Android) would unlock OS-level privileges. This deeper integration would allow the system to completely neutralize Fake GPS applications by detecting "Mock Location" background processes directly at the operating system level. Furthermore, a Native App could leverage on-device Neural Processing Units (NPUs) to dramatically accelerate MediaPipe processing and reduce network dependency.

#### 4.4.3. Cross-Domain Applicability and Ecosystem Expansion
The stateless AI architecture and flexible backend logic ensure the system can effortlessly scale out horizontally to support university-wide deployments involving tens of thousands of students. Beyond the educational sector, the project possesses high commercial potential. With minor adjustments to the core business logic, the system could be readily adapted for:
*   Corporate and factory employee time-tracking (Enterprise Time-tracking).
*   Automated access control for large-scale events and conferences (Event Access Control).
