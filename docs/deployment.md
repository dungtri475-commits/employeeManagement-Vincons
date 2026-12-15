# Build và triển khai

## Cấu hình tại máy phát triển

Dùng Node.js 24, npm và clasp 3. Chạy lệnh trong thư mục chứa `package.json`. Sau khi clone, tạo tệp cấu hình từ các tệp mẫu nếu chưa có. Giữ nguyên cấu hình đã có khi nâng cấp.

| Tệp mẫu | Tệp local | Giá trị cần điền |
| --- | --- | --- |
| `.clasp.json.example` | `.clasp.json` | `scriptId` của dự án Apps Script và `parentId` của bảng tính. Giữ `rootDir` là `dist/apps-script` |
| `deployment.local.json.example` | `deployment.local.json` | `dataSheetId` dạng số từ tham số gid của tab Data |
| `front-end/api.local.json.example` | `front-end/api.local.json` | `webAppUrl` của Web App, kết thúc bằng `/exec` |

Chỉ URL Web App được dùng trong bản web tĩnh và người dùng trình duyệt có thể thấy URL này. Giữ riêng các tệp local, thông tin đăng nhập, bản sao dữ liệu và thư mục dist.

## Kết nối Vercel với Apps Script

Trong Settings → Environment Variables của dự án, đặt `APPS_SCRIPT_URL` cho Production bằng URL Web App kết thúc bằng `/exec`. Chọn URL của bản triển khai đã kiểm tra với đúng tab Data. Dùng URL thử nghiệm riêng cho Preview nếu cần gửi dữ liệu thử. Chỉ URL công khai này được nhúng vào JavaScript của trang web. Không điền token, đường dẫn bảng tính hay URL trình chỉnh sửa Apps Script.

Chạy `npm run build:web` từ thư mục gốc và dùng `dist/web` làm Output Directory. Sau khi thay đổi biến, cần tạo bản build mới. Trên máy phát triển, `APPS_SCRIPT_URL` được ưu tiên hơn `front-end/api.local.json`. Bản Production trên Vercel sẽ dừng với thông báo cụ thể nếu thiếu biến. Trong HTML Service, biểu mẫu tiếp tục dùng `google.script.run`.

## Kiểm tra gói

```sh
npm ci
npm test
npm run build
npm run clasp:status
```

Chỉ các tệp trong `dist/apps-script/` được clasp quản lý. Kiểm tra đúng dự án, tab và danh sách tệp trước khi đồng bộ. Nếu build phát hiện tệp lạ trong thư mục đích, kiểm tra và sao lưu tệp đó trước khi tạo lại gói.

## Xuất bản khi đã được phép

1. Đăng nhập clasp bằng tài khoản quản lý đúng dự án Google. Kiểm tra quyền của tài khoản với bảng tính đích.
2. Chạy `npm run clasp:push` để build lại và đồng bộ mã với dự án Google Apps Script. Thao tác này có thể thay đổi mã mà menu trong Sheets sử dụng.
3. Trong Apps Script, chọn Deploy → Manage deployments, chỉnh sửa Web App hiện có và chọn phiên bản mới để giữ URL. Kiểm tra tài khoản thực thi và phạm vi truy cập trước khi triển khai. Manifest hiện cho phép truy cập biểu mẫu ẩn danh và thực thi bằng tài khoản triển khai.
4. Khi sử dụng web tĩnh, chạy `npm run build:web` với URL đã cấu hình và chỉ phục vụ thư mục `dist/web/`. Có thể dùng Live Server với thư mục `front-end/` trong lúc phát triển.
5. Kiểm tra trên bảng thử riêng trước khi nhận dữ liệu thật. Kiểm tra cả mã trùng, số điện thoại có số 0 đầu và quyền tra cứu.

Push GitHub chạy CI. CI không có bước triển khai Google Apps Script hay GitHub Pages.
