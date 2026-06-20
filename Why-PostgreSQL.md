# Lý do chọn PostgreSQL cho dự án Smart Attendance System

Tài liệu này trình bày các căn cứ kỹ thuật và kiến trúc giải thích tại sao **PostgreSQL** là hệ quản trị cơ sở dữ liệu (DBMS) tối ưu nhất, mang tính "tiêu chuẩn ngành" (industry standard) cho dự án Điểm danh Thông minh (Smart Attendance System).

Dự án có hai đặc điểm dữ liệu cốt lõi và phức tạp:
1. **Dữ liệu tọa độ (GPS)** để xác minh vị trí người dùng.
2. **Dữ liệu Vector (Face Embeddings)** từ AI model (InsightFace) để nhận diện khuôn mặt.

Thay vì sử dụng nhiều loại cơ sở dữ liệu phân mảnh (MySQL cho dữ liệu quan hệ, MongoDB cho tọa độ, Milvus/Pinecone cho vector), PostgreSQL cung cấp giải pháp **"Tất cả trong một" (All-in-one)** vượt trội nhờ hệ sinh thái extension mạnh mẽ của nó.

---

## 1. Xử lý Dữ liệu Tọa độ Vị trí (GPS) bằng PostGIS

Trong quy trình điểm danh qua định vị, hệ thống cần tính toán khoảng cách từ thiết bị của sinh viên đến tọa độ trung tâm của phòng học (hoặc khuôn viên trường) theo thời gian thực.

### Ưu điểm của PostGIS:
- **Tiêu chuẩn vàng về GIS:** PostGIS biến PostgreSQL thành một hệ quản trị cơ sở dữ liệu không gian thực thụ. Nó cung cấp hơn 1000 hàm xử lý không gian (hỗ trợ cả 2D và 3D), mạnh hơn rất nhiều so với các hàm Spatial cơ bản của MySQL hay MongoDB.
- **Tính toán trực tiếp tại Database:** Bạn có thể tính toán khoảng cách (ví dụ bằng hàm `ST_DistanceSphere`) và lọc những sinh viên nằm trong bán kính cho phép (ví dụ 50 mét) ngay trong câu lệnh SQL. Điều này giúp loại bỏ việc phải kéo hàng ngàn bản ghi về Backend để tính toán logic, tối ưu hóa băng thông và thời gian xử lý.
- **Chỉ mục không gian (Spatial Indexes):** PostGIS hỗ trợ các chỉ mục đặc biệt (như R-Tree/GiST) giúp các truy vấn tìm kiếm "điểm nằm trong bán kính" có tốc độ phản hồi cực kỳ nhanh (mili-giây).

---

## 2. Xử lý Dữ liệu Khuôn mặt (Face ID Embeddings) bằng pgvector

Để nhận diện khuôn mặt, `ai-service` trích xuất đặc trưng hình ảnh thành một vector (mảng các số thực). Để tìm ra sinh viên khớp với khuôn mặt được quét, hệ thống phải thực hiện so khớp vector (Vector Similarity Search).

### Ưu điểm của pgvector:
- **Truy vấn Vector trực tiếp bằng SQL:** `pgvector` cho phép lưu trữ kiểu dữ liệu `vector` và thực hiện các thuật toán tính khoảng cách (Cosine, L2 distance, Inner product) ngay trong PostgreSQL.
- **Hybrid Search (Tìm kiếm kết hợp):** Đây là sức mạnh tuyệt đối của pgvector. Nếu dùng Database Vector độc lập (như Milvus), bạn rất khó để thực hiện câu lệnh: *"Tìm khuôn mặt giống nhất, nhưng CHỈ TRONG danh sách các sinh viên thuộc Lớp học A, Ca học B"*. Với pgvector, bạn chỉ cần dùng `JOIN` và `WHERE` chuẩn của SQL kết hợp với phép toán so sánh vector, giúp bảo mật dữ liệu và tăng độ chính xác lên tối đa.
- **Index chuyên dụng cho AI:** Hỗ trợ các chỉ mục vector tốc độ cao như HNSW (Hierarchical Navigable Small World) và IVFFlat, giúp tốc độ tra cứu AI ở quy mô dưới 50 triệu vector nhanh tương đương các DB Vector chuyên dụng.

---

## 3. Kiến trúc "Single Source of Truth" (Nguồn Chân Lý Duy Nhất)

Việc duy trì một kiến trúc hệ thống sử dụng nhiều Database (Polyglot Persistence) như MySQL + Redis + VectorDB gây ra rất nhiều rủi ro:
- **Nguy cơ lỗi đồng bộ (Data Inconsistency):** Khi xóa một sinh viên, bạn phải đảm bảo hệ thống xóa bản ghi ở MySQL và đồng thời phải gọi API để xóa vector ở DB Vector. Nếu mạng bị lỗi giữa chừng, dữ liệu sẽ bị "mồ côi" hoặc sai lệch.
- **Tính toàn vẹn giao dịch (ACID Compliance):** PostgreSQL hỗ trợ ACID. Nghĩa là việc thêm/sửa/xóa thông tin cá nhân của sinh viên và Face ID vector của sinh viên đó được đưa vào cùng 1 **Transaction**. Hoặc thành công tất cả, hoặc rollback tất cả. Đảm bảo dữ liệu luôn chính xác 100%.
- **Giảm tải DevOps:** Chỉ cần duy trì, backup, và monitor một hệ thống Database duy nhất thay vì 3-4 hệ thống khác nhau, tiết kiệm tài nguyên máy chủ và chi phí vận hành.

---

## 4. Các tài liệu Benchmark tham khảo

Các báo cáo dưới đây chứng minh PostgreSQL hoàn toàn đủ khả năng (thậm chí tốt hơn) so với các lựa chọn phân mảnh khác:

1. **Về khả năng Vector Search:** 
   - [Zilliz Benchmark (pgvector vs Milvus)](https://zilliz.com/blog/vector-database-benchmark): Chứng minh ở quy mô dữ liệu doanh nghiệp và trường học, pgvector cung cấp tốc độ phản hồi tính bằng mili-giây, đủ đáp ứng thời gian thực (Real-time).
   - [PostgreSQL (pgvector) vs Dedicated Vector Databases (Dev.to)](https://dev.to/zenvanriel/pgvector-vs-dedicated-vector-databases): Lời khuyên từ chuyên gia *"Hãy bắt đầu với pgvector nếu bạn dùng Postgres"* nhờ sức mạnh của ACID và SQL join.

2. **Về khả năng Geospatial (Không gian):**
   - [Choosing between PostGIS and MongoDB for Geospatial Data](https://dev.to/choosing-between-postgis-and-mongodb-for-geospatial-data): Khẳng định MongoDB phù hợp ghi log lưu lượng lớn, nhưng PostGIS áp đảo hoàn toàn khi cần Query phân tích tính toán khoảng cách.
   - [A Comparison of Spatial Databases](https://www.researchgate.net/publication/282245224_Performance_evaluation_of_spatial_databases): Nghiên cứu khoa học chỉ ra trình tối ưu hóa truy vấn (Query Planner) của PostgreSQL/PostGIS thông minh và vượt trội hơn hẳn MySQL Spatial.

---

## Kết luận

Dự án **Smart Attendance System** là sự hội tụ của dữ liệu quan hệ truyền thống (Sinh viên, Lớp học, Lịch trình), dữ liệu không gian (GPS check-in) và dữ liệu AI (Face ID vector). 

**PostgreSQL (kết hợp PostGIS và pgvector)** là công nghệ duy nhất trên thị trường hiện nay có thể giải quyết xuất sắc đồng thời cả 3 bài toán này trong cùng một môi trường. Nó là lựa chọn thông minh nhất để tối ưu hóa hiệu năng, giảm rủi ro về cấu trúc và thể hiện tư duy thiết kế hệ thống chuyên nghiệp của kỹ sư phần mềm.
