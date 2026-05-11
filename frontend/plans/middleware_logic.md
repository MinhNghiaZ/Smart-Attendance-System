# 🛡️ Luồng Bảo Mật Middleware & Phân Quyền (RBAC)

File `src/middleware.ts` là tấm khiên bảo vệ đầu tiên của ứng dụng Next.js. Logic của nó sẽ được thực thi trên môi trường Edge trước khi bất kỳ Route nào được render.

## 1. Flow Kiểm tra (Logic Flow)
Khi có một Request đến một đường dẫn được bảo vệ (Protected Route):

1. **Bỏ qua Public Routes**: Nếu request vào `/login` hoặc `/api/auth`, hoặc các file tĩnh (CSS, JS, Hình ảnh) -> Cho phép đi qua (Next).
2. **Kiểm tra Token**: Đọc `HttpOnly Cookie` (ví dụ tên cookie là `sas_token`).
   - Nếu KHÔNG CÓ token -> Chuyển hướng (Redirect) về `/login`.
3. **Giải mã & Xác thực (Verify JWT)**:
   - Sử dụng thư viện `jose` (vì Edge runtime không hỗ trợ thư viện `jsonwebtoken` thông thường của Node.js).
   - Giải mã token để lấy payload: `{ user_id, role_name, exp }`.
   - Nếu token hết hạn hoặc sai -> Xóa cookie -> Chuyển hướng về `/login`.
4. **Kiểm tra Quyền (RBAC Check)**:
   - Nếu `pathname.startsWith('/admin')` VÀ `role_name !== 'admin'` -> Redirect `/unauthorized`.
   - Nếu `pathname.startsWith('/lecturer')` VÀ `role_name !== 'lecturer'` -> Redirect `/unauthorized`.
   - Nếu `pathname.startsWith('/student')` VÀ `role_name !== 'student'` -> Redirect `/unauthorized`.
5. **Cho phép đi tiếp**: Nếu vượt qua hết các điều kiện -> `NextResponse.next()`.

## 2. Lưu ý về UI/UX
- Nếu người dùng đã login (`sas_token` hợp lệ) mà cố tình truy cập lại trang `/login`, Middleware sẽ tự động đá văng về Dashboard tương ứng với `role_name` của họ.
