# Cài Supabase cho Chia Thưởng

## 1. Tạo dự án và bảng

1. Đăng nhập Supabase Dashboard, chọn tổ chức dùng gói **Free**, rồi chọn **New project**.
2. Đặt tên, chọn vùng gần nơi sử dụng, tạo mật khẩu cơ sở dữ liệu mạnh và lưu riêng. Chọn **Create new project** rồi đợi dự án sẵn sàng.
3. Vào **SQL Editor → New query**, dán toàn bộ nội dung [schema.sql](schema.sql) và bấm **Run**. Chạy bằng tài khoản quản trị dự án trong SQL Editor.
4. Trong **Table Editor**, kiểm tra schema `public` có đủ `stores`, `roles`, `employees`, `periods`, `entries` và cả năm bảng đều bật RLS (Row Level Security).

Có thể chạy lại cùng tệp. Tệp tạo bảng còn thiếu, thay các chính sách và trigger cùng tên, giữ nguyên dữ liệu. Nếu đã có bảng cùng tên nhưng khác cấu trúc, cần đối chiếu cấu trúc trước vì `CREATE TABLE IF NOT EXISTS` sẽ bỏ qua bảng đó.

## 2. Đăng nhập qua email

- Trong **Authentication → Providers** (hoặc **Sign In / Providers**), mở **Email**, bật **Enable Email provider** và lưu. Cho phép đăng ký nếu muốn người dùng mới tự tạo tài khoản qua email.
- Vào **Authentication → Email Templates → Magic Link**. Cách gửi phụ thuộc vào mẫu email và màn hình đăng nhập của ứng dụng.
  - **Nhập mã OTP** — chèn `{{ .Token }}` vào nội dung, chẳng hạn `Mã đăng nhập của bạn là {{ .Token }}`. Người dùng nhập mã trong ứng dụng.
  - **Bấm liên kết** — giữ liên kết mặc định dùng `{{ .ConfirmationURL }}`. Người dùng mở liên kết trong email để quay lại trang.
- Lưu mẫu. Khi cần gửi thư cho người ngoài nhóm dự án, kiểm tra giới hạn của dịch vụ gửi thư mặc định và cấu hình SMTP riêng nếu cần.

## 3. Cho phép chuyển về GitHub Pages

Mở **Authentication → URL Configuration**. Lấy URL thật của trang đã triển khai trong **GitHub → Settings → Pages**, gồm cả đường dẫn kho mã nếu có.

| Mục | Giá trị minh họa |
| --- | --- |
| Site URL | `https://tai-khoan.github.io/chia-thuong/` |
| Redirect URLs → Add URL | `https://tai-khoan.github.io/chia-thuong/` |

Thay bằng URL thật ở **cả hai mục** và lưu. Nếu ứng dụng truyền `emailRedirectTo` riêng, thêm đúng URL đó vào **Redirect URLs**. Kiểm tra chữ hoa, chữ thường và dấu `/` cuối đường dẫn. Dùng địa chỉ trang web đã phát hành, tránh dùng địa chỉ kho mã trên github.com.

## 4. Kết nối ứng dụng

1. Sao chép **Project URL** trong **Connect** hoặc **Project Settings → Data API**.
2. Vào **Project Settings → API Keys**, tìm khóa **anon** (có thể nằm trong **Legacy API Keys**).
3. Trong `js/config.js`, điền hai giá trị tương ứng, giữ nguyên tên cấu hình của ứng dụng.

```js
window.ChiaThuongConfig = {
  SUPABASE_URL: "https://ma-du-an.supabase.co",
  SUPABASE_ANON_KEY: "dan-anon-key-vao-day"
};
```

**Có thể công khai anon key trên GitHub Pages vì cả năm bảng đã bật RLS**, có chính sách chỉ cho chủ quán thao tác dữ liệu của mình và đã thu hồi quyền bảng của khách chưa đăng nhập. Khóa công khai giúp kết nối dự án. Phiên đăng nhập xác định chủ quán qua `auth.uid()`.

**KHÔNG BAO GIỜ đưa service_role key vào web, kho mã hay tệp cấu hình phía trình duyệt.** Khóa này có thể bỏ qua RLS. Giữ kín cả khóa `sb_secret_…` và mật khẩu cơ sở dữ liệu.

## 5. Kiểm tra sau khi triển khai

- Đăng nhập bằng tài khoản thử A, tạo quán, chức danh, người, kỳ nháp và một dòng giờ. Dùng tài khoản thử B trong cửa sổ riêng để xác nhận B không thấy dữ liệu của A. SQL Editor thường chạy với quyền quản trị nên không thể dùng kết quả hiển thị ở đó để kết luận về RLS của ứng dụng.
- Dùng hai quán cùng chủ để kiểm tra chức danh và người của quán này không thể gắn vào quán kia. Schema giữ cố định quán của chức danh, người và kỳ sau khi tạo.
- Chốt kỳ rồi thử thêm, sửa, xóa dòng giờ. Cả ba thao tác phải bị từ chối. Xóa người, kỳ hoặc quán làm mất dòng đã chốt cũng bị chặn. Đổi kỳ về `nhap` trước khi sửa. Với người nghỉ làm, có thể đặt `active = false` để giữ lịch sử.

## 6. Lưu ý gói Free

Theo các giới hạn dùng để lập hướng dẫn này, dự án có thể tạm dừng sau **7 ngày không hoạt động**, dung lượng cơ sở dữ liệu **500 MB** và **không có sao lưu tự động** cho người dùng gói Free. Chủ động xuất và lưu bản sao ở nơi riêng tư sau mỗi kỳ chốt. Kiểm tra lại hạn mức trong Dashboard khi triển khai vì gói dịch vụ có thể thay đổi.
