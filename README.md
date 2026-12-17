# Chia Thưởng

Ứng dụng web tĩnh cho quán nhỏ. Giao diện tiếng Việt, dùng trên điện thoại hoặc máy tính. Không cần cài gói hay chạy bước build.

## Chạy thử

Mở `index.html` bằng trình duyệt hiện đại. Chọn **Dùng dữ liệu mẫu** để xem ngay một kỳ của Quán Cà Phê Mẫu với 8 nhân viên giả. Tổng thực nhận mẫu là **12.699.000 đ**, gồm 200.000 đ thưởng riêng và chênh làm tròn −1.000 đ.

Để dùng địa chỉ ổn định trên máy, mở terminal tại thư mục có `index.html` và chạy

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Truy cập [trang chạy thử](http://localhost:8000/). Dùng localhost hoặc HTTPS để trình duyệt hỗ trợ `crypto.randomUUID()`. Khi mở trực tiếp bằng `file://`, cách lưu dữ liệu phụ thuộc trình duyệt. Nên xuất sao lưu trước khi chuyển sang địa chỉ khác.

## Năm bước sử dụng

1. Ở **Tổng quan**, tạo hoặc chọn quán.
2. Mở **Nhân viên**, thêm người và kiểm tra hệ số vai trò. Bỏ chọn **Đang làm việc** để cho nghỉ. Các kỳ đã lưu vẫn giữ danh sách cũ.
3. Chọn **Chia thưởng kỳ mới**, nhập tên kỳ, ngày, quỹ, tỷ lệ quản lý và mức làm tròn.
4. Nhập giờ từng người. Tab hoặc Enter chuyển xuống dòng dưới, Shift + Tab quay lại. Có thể dán hai cột Tên và Giờ từ Excel. Xem các dòng bị bỏ qua trước khi xác nhận. Thưởng riêng cộng thêm ngoài quỹ.
5. **Lưu nháp** hoặc **Chốt kỳ**. Vào **Xuất** để tải Excel hai sheet hoặc in phiếu A4. Kỳ đã chốt phải mở lại trước khi sửa.

**Lịch sử** cho phép nhân bản kỳ sang tháng hiện tại. App giữ quỹ, tỷ lệ, mức làm tròn và giờ của người đang làm có cùng mã hồ sơ. Thưởng riêng đặt lại bằng 0. Kiểm tra giờ của hồ sơ mới trước khi chốt.

## Cách tính

- Trọng số bằng giờ công nhân hệ số. Mặc định mọi người chia chung theo trọng số.
- Khi tỷ lệ quản lý lớn hơn 0 và nhóm quản lý có trọng số dương, app dành phần quỹ tương ứng cho nhóm này. Những người còn lại chia phần còn lại. Nếu nhóm quản lý không có trọng số, app báo và chia chung.
- Quỹ nhóm không có trọng số được ghi vào **Không chia được**. Phần chia mỗi người bằng quỹ nhóm nhân trọng số cá nhân rồi chia tổng trọng số nhóm.
- Cộng thưởng riêng trước khi làm tròn thực nhận từng người, đúng nửa làm tròn lên. Chọn **Không** để làm tròn đến từng đồng. Phần chia trên màn hình hiển thị đến đồng, phép tính vẫn dùng giá trị chưa làm tròn.
- Chênh làm tròn bằng tổng thực nhận trừ (quỹ − phần không chia được + thưởng riêng). App không tự bù chênh vào bất kỳ ai.

## Lưu và sao lưu

Không đăng nhập thì dữ liệu nằm trong localStorage của trình duyệt, theo địa chỉ trang. Xóa dữ liệu trình duyệt hoặc đóng phiên riêng tư có thể làm mất dữ liệu. Hãy dùng **Sao lưu dữ liệu** ở cuối trang để xuất file JSON định kỳ. Chỉ các kỳ đã lưu được sao lưu. Giữ file ở nơi riêng tư.

Nhập JSON tạo thêm bản sao với mã mới. Đăng nhập sẽ hiển thị dữ liệu tài khoản. Dùng **Tài khoản → Đưa dữ liệu máy này lên tài khoản** trên trình duyệt và địa chỉ trang đã dùng để nhập dữ liệu. Bản máy được giữ nguyên. Nhập nhiều lần có thể tạo quán trùng. Hai nơi lưu không tự đồng bộ.

Nếu CDN không tải được, có thể dùng dữ liệu trên máy và in phiếu khi đã mở được trang. Xuất Excel cần SheetJS. Đăng nhập và lưu trực tuyến cần Supabase cùng kết nối mạng.

## Bật Supabase (tùy chọn)

1. Tạo dự án Supabase và áp dụng `supabase/schema.sql` trong SQL Editor. Kiểm tra đã bật RLS và chính sách chủ quán cho cả năm bảng trước khi dùng dữ liệu thật.
2. Bật đăng nhập Email, sử dụng mẫu email có liên kết đăng nhập (magic link). Trong URL Configuration, đặt Site URL và thêm địa chỉ trang vào Redirect URLs. Địa chỉ cần khớp cả đường dẫn thư mục dự án, dấu gạch cuối và `index.html` nếu có. Thêm `http://localhost:8000/` nếu thử trên máy.
3. Trong `js/config.js`, dán Project URL vào `SUPABASE_URL` và khóa công khai anon vào `SUPABASE_ANON_KEY`. Không đưa khóa bí mật hoặc service_role lên web. Để trống cả hai nếu chỉ lưu trên máy.
4. Mở trang qua localhost hoặc HTTPS, chọn **Đăng nhập**, nhập email rồi mở liên kết trong email trên cùng trình duyệt. Chọn **Tài khoản** để chuyển dữ liệu hoặc đăng xuất.

Mỗi lần lưu trực tuyến có thể gồm nhiều lần ghi. App ghi các dòng giờ trước khi chốt. Nếu mất kết nối giữa chừng, tải lại để đối chiếu kỳ và các dòng đã lưu. Tránh sửa đồng thời cùng một kỳ trên nhiều thiết bị.

## Đưa lên GitHub Pages

1. Đưa `index.html`, `css/` và `js/` vào thư mục gốc của kho GitHub. Không tải lên các file sao lưu, file Excel hay thông tin riêng tư.
2. Trong **Settings → Pages**, chọn **Deploy from a branch**, chọn nhánh chứa mã, chọn thư mục `/ (root)` rồi lưu.
3. Mở địa chỉ HTTPS do Pages cung cấp. Nếu bật Supabase, cập nhật URL chuyển hướng theo địa chỉ này. Thử dữ liệu mẫu, xuất và in trước khi nhập số liệu thật.

## Tệp chính

- `index.html` và `css/style.css` dựng khung trang, giao diện sáng/tối và kiểu in A4.
- `js/app.js` quản lý các màn hình và thao tác. Khi sửa hồ sơ ảnh hưởng kỳ đã chốt, app giữ hồ sơ cũ cho lịch sử. Phiên bản vai trò cũ dùng giá trị sort âm.
- `js/calc.js` cung cấp hàm thuần `window.ChiaThuong.tinh(input)`.
- `js/config.js` và `js/store.js` cấu hình và lưu dữ liệu qua API chung.
- `js/export.js` tạo hai sheet **Bảng chia**, **Cách tính** và phiếu ký nhận.