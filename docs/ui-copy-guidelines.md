> 🌐 Language: **English & Tiếng Việt** | Back to: [README](../README.md) · [README (VI)](../README.vi.md)

# Thuật ngữ và câu chữ giao diện

Áp dụng cho giao diện quản trị viên, giảng viên, sinh viên và báo cáo xuất từ giao diện.

| Khái niệm | Tiếng Việt | English |
|---|---|---|
| Subject | Môn học | Course |
| ClassSection | Lớp học phần | Course section |
| ClassSession | Buổi học | Class session |
| SectionSchedule | Lịch học định kỳ | Recurring schedule |
| SELF_CHECKIN | Tự điểm danh | Self check-in |
| MANUAL | Ghi nhận thủ công | Manual recording |
| present | Có mặt | Present |
| late | Đi trễ | Late |
| absent | Vắng mặt | Absent |
| excused | Vắng có phép | Excused absence |
| pending (điểm danh) | Chưa điểm danh | Not checked in |
| Dispute | Yêu cầu xem xét điểm danh | Attendance review request |
| pending (yêu cầu) | Chờ xem xét | Awaiting review |
| approved / rejected | Đã chấp thuận / Đã từ chối | Approved / Rejected |

- Mã môn học không phải mã lớp học phần. Nhãn phải đúng dữ liệu được hiển thị.
- Số buổi học không phải số tiết. Khi hiển thị hai số, ghi rõ buổi đã học / tổng số.
- Duyệt yêu cầu hiện chuyển kết quả sang `excused`. Không mô tả thao tác này là xác nhận có mặt.
- Kiểm tra vị trí khuôn viên chỉ là bước kiểm tra thiết bị, chưa ghi nhận điểm danh. Điểm danh thật áp dụng điều kiện của buổi học trên server.
- Hết thời gian tự điểm danh không đồng nghĩa thao tác vừa tự động ghi nhận vắng mặt.
- Thông báo nêu kết quả thực tế và bước tiếp theo. Không dùng lời khen, khẩu hiệu hoặc cam kết chưa có căn cứ.
- Không hiển thị tên Wi-Fi, sai số vị trí hoặc kết quả xác minh giả làm minh chứng thật.
- Giữ mã lỗi và tên API trong code; dùng bản dịch để giải thích cho người dùng. Giữ biến nội suy đồng nhất giữa tiếng Việt và tiếng Anh.
- Tên thương hiệu và tên môn học là dữ liệu riêng, không đổi theo quy tắc biên tập chung.
