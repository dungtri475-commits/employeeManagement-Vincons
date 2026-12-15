# Giao tiếp với Apps Script

Trang tĩnh gửi POST tới URL kết thúc bằng `/exec` với `Content-Type: text/plain;charset=UTF-8`. Nội dung là JSON tối đa 64 KiB. Client cần đọc trường `success` trong phản hồi sau chuyển hướng.

| action | data | Kết quả khi thành công |
| --- | --- | --- |
| `validateEmployeeField` | `field`, `value` | `valid`, `errors` |
| `validateEmployee` | Đối tượng năm trường | `valid`, `errors` |
| `saveEmployee` | Đối tượng năm trường | Bản ghi đã chuẩn hóa |

Năm trường dạng chuỗi gồm `employeeId`, `fullName`, `phoneNumber`, `subject` và `regiment`. Giữ số điện thoại ở dạng chuỗi để bảo toàn số 0 đầu tiên.

## Ví dụ kiểm tra một trường

```json
{"action":"validateEmployeeField","data":{"field":"employeeId","value":"A"}}
```

Khi yêu cầu kiểm tra hợp lệ nhưng dữ liệu sai, phản hồi có `success: true` và `data.valid: false`. Lỗi từng trường nằm trong `data.errors`.

## Lỗi khi gửi yêu cầu

| Mã | Cách xử lý |
| --- | --- |
| `BAD_REQUEST` | Kiểm tra định dạng, kích thước và action |
| `VALIDATION_ERROR` | Hiển thị lỗi trong `error.fields` khi lưu qua HTTP |
| `DUPLICATE_EMPLOYEE_ID` | Kiểm tra mã nhân viên đã tồn tại |
| `INVALID_SHEET_HEADER` | Kiểm tra hàng tiêu đề của tab Data. Yêu cầu này dừng trước khi ghi |
| `BUSY` | Chờ khóa được giải phóng rồi thử lại |
| `SERVER_ERROR` | Kiểm tra cấu hình và lịch sử thực thi Apps Script trước khi gửi lại |

HTML Service gọi các hàm kiểm tra và lưu qua `google.script.run`. Các hàm này trả trực tiếp kết quả nghiệp vụ. Tra cứu danh sách, tìm kiếm và lọc chỉ dành cho tài khoản triển khai qua Apps Script.
