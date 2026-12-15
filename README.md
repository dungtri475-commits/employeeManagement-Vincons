# Quản lý học viên Vincons

Kho này chứa biểu mẫu nhập học viên và mã Google Apps Script. Mỗi học viên có đúng năm trường. Có thể dùng biểu mẫu từ Web App, từ menu Học viên trong Google Sheets hoặc trên máy chủ web tĩnh.

## Bắt đầu

Dùng Node.js 24 và npm tại thư mục gốc của repo.

```sh
npm ci
npm test
npm run build
```

Các lệnh trên chạy được khi chưa cấu hình Google. Bộ kiểm thử dùng bảng tính mô phỏng. Để lưu dữ liệu thật, hãy cấu hình theo [hướng dẫn triển khai](docs/deployment.md).

| Thư mục | Chức năng |
| --- | --- |
| `front-end/` | Trang HTML, CSS, router và JavaScript gọi server |
| `backend/` | Model, Controller, Service, Validator, Repository và Core |
| `backend/tests/` | Kiểm thử bằng Node.js |
| `backend/tools/` | Đóng gói giao diện và mã Apps Script |
| `dist/web/` | Bản web tĩnh tạo từ mã nguồn |
| `dist/apps-script/` | Gói duy nhất được đồng bộ bằng clasp |

Chỉnh sửa mã trong `front-end/` và `backend/`. Mỗi lần build sẽ tạo lại các tệp trong `dist/`. Workflow CI chạy kiểm thử và build khi có pull request hoặc push vào main. Việc xuất bản do người quản lý dự án thực hiện riêng.

Đọc thêm [kiến trúc](docs/architecture.md) và [giao tiếp với server](docs/api.md).
