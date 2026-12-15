# Kiến trúc

## Luồng nhập học viên

1. Trang `inputEmployee` kiểm tra từng ô, chuẩn hóa khoảng trắng và đổi `employeeCode` thành `employeeId`.
2. `employeeService.js` dùng `google.script.run` bên trong HTML Service. Trang tĩnh gửi POST tới URL Web App.
3. Controller chỉ cho phép biểu mẫu công khai kiểm tra hoặc lưu. Service chuẩn hóa lại và Validator kiểm tra đầy đủ ở server trước khi mở bảng.
4. Service giữ ScriptLock trong thời gian kiểm tra mã trùng và ghi. Repository kiểm tra tên, ID tab và tiêu đề, ghi bản ghi rồi gọi `SpreadsheetApp.flush()` trước khi nhả khóa.
5. Biểu mẫu chỉ xóa nội dung sau khi nhận đúng mã và đủ năm trường dạng chuỗi. Khi mất phản hồi, hãy kiểm tra mã trong bảng trước khi gửi lại.

## Các tầng trong backend

| Thư mục | Trách nhiệm |
| --- | --- |
| `core/` | doGet, doPost, menu Sheets và HTML Service |
| `controller/` | Kiểm tra yêu cầu HTTP, phân quyền tra cứu, chuyển kết quả thành dữ liệu thuần |
| `model/` | Employee giữ năm thuộc tính riêng và chuyển đổi giữa đối tượng và dòng dữ liệu |
| `validator/` | Kiểm tra định dạng và từ chối công thức trong dữ liệu nhập |
| `service/` | Chuẩn hóa Unicode, kiểm tra trùng, điều phối khóa và xử lý truy vấn |
| `repository/` | Truy cập tab Data và ánh xạ các cột |

Tra cứu trùng mã quét cột mã một lần, chi phí thời gian và bộ nhớ O(n) với n học viên. Chỉ đọc thêm dòng chi tiết khi tìm thấy mã khớp. Tìm kiếm và lọc đọc năm cột theo lô.

## Đóng gói

Nguồn giao diện được dùng chung. Gói HTML Service nhúng script, CSS và tài nguyên route để có thể chạy trong Web App hoặc hộp thoại Sheets. Bản web tĩnh dùng các tệp riêng. Build sinh `backend/core/DeploymentConfig.gs` bên trong gói Apps Script từ cấu hình local.
