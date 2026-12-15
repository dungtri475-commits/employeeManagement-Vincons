# Cấu trúc Backend quản lý học viên

Backend chạy trên Google Apps Script V8 và lưu học viên vào tab `Data` của Google Sheets. Thư mục `core/` tiếp nhận yêu cầu của ứng dụng. Thư mục `employee/` tập hợp các lớp xử lý học viên. Mỗi yêu cầu lưu đi qua cùng một `EmployeeService`, dù người dùng mở biểu mẫu trong Sheets hay trên website.

## 1. Cây thư mục

```text
backend/
├── core/
│   ├── Main.gs
│   └── HtmlServiceUtils.gs
├── employee/
│   ├── controller/
│   │   ├── EmployeeController.gs
│   │   └── EmployeeHttpController.gs
│   ├── model/
│   │   └── Employee.gs
│   ├── service/
│   │   └── EmployeeService.gs
│   ├── validator/
│   │   └── EmployeeValidator.gs
│   └── repository/
│       └── EmployeeRepository.gs
├── tools/
│   └── build.cjs
├── tests/
│   ├── runtime.cjs
│   ├── build.test.cjs
│   ├── employee.test.cjs
│   ├── http.test.cjs
│   └── web.test.cjs
└── doc/
    └── cau-truc-backend.md
```

Các tệp `.gs` trong `core/` và `employee/` chứa mã chạy trên Apps Script. Các tệp `.cjs` trong `tools/` và `tests/` chạy bằng Node.js để đóng gói và kiểm thử. Thư mục `doc/` lưu tài liệu mô tả mã nguồn.

## 2. Yêu cầu từ giao diện đi qua đâu?

[employeeService.js](../../front-end/services/employeeService.js) ở Front-end chọn cách gọi dựa trên sự hiện diện của `google.script.run`. [EmployeeService.gs](../employee/service/EmployeeService.gs) ở Backend thực hiện nghiệp vụ cho cả hai cách gọi.

```mermaid
flowchart TD
    A["Web App hoặc hộp thoại Sheets"] -->|google.script.run| B["EmployeeController.gs"]
    C["Website tĩnh"] -->|POST /exec| D["Main.gs · doPost"]
    D --> E["EmployeeHttpController.gs"]
    B --> F["EmployeeService.gs"]
    E --> F
    F -->|Tạo đối tượng| G["Employee.gs"]
    F -->|Kiểm tra dữ liệu| H["EmployeeValidator.gs"]
    F -->|Tra cứu hoặc lưu| I["EmployeeRepository.gs"]
    I --> J["Google Sheets · Data"]
```

### 2.1. `core/` — Điểm vào ứng dụng

| Tệp | Hàm | Trách nhiệm |
| --- | --- | --- |
| [Main.gs](../core/Main.gs) | `doGet()` | Trả về giao diện HTML khi người dùng mở Web App. |
| | `doPost(e)` | Chuyển `e.postData` cho `handleEmployeePost_()`, sau đó dùng `ContentService` trả JSON cho website. |
| | `onOpen()` | Thêm mục **Học viên → Nhập thông tin** khi người có quyền chỉnh sửa mở bảng tính liên kết. |
| | `showEmployeeForm()` | Mở biểu mẫu trong hộp thoại kích thước 480 × 640 bên trong Sheets. |
| [HtmlServiceUtils.gs](../core/HtmlServiceUtils.gs) | `getFrontend_()` | Dùng `HtmlService` nạp `front-end/index` đã đóng gói, đặt tiêu đề và cấu hình viewport. Cả `doGet()` và `showEmployeeForm()` đều gọi hàm này. |

### 2.2. `employee/controller/` — Tiếp nhận yêu cầu và trả kết quả

[EmployeeController.gs](../employee/controller/EmployeeController.gs) cung cấp các hàm mà giao diện HTML Service gọi qua `google.script.run`. [EmployeeHttpController.gs](../employee/controller/EmployeeHttpController.gs) tiếp nhận yêu cầu POST từ website tĩnh. Cả hai chuyển xử lý nghiệp vụ sang Service.

| Hàm qua HTML Service | `action` qua POST | Phương thức của Service | Kết quả |
| --- | --- | --- | --- |
| `validateEmployeeField(field, value)` | `validateEmployeeField` | `validateField(field, value)` | Trạng thái hợp lệ và lỗi của một trường |
| `validateEmployee(data)` | `validateEmployee` | `validateInput(data)` | Trạng thái hợp lệ và lỗi của cả biểu mẫu |
| `saveEmployee(data)` | `saveEmployee` | `save(data)` | Năm trường đã chuẩn hóa của học viên vừa lưu |
| `getAllEmployees()` | Không hỗ trợ | `getAll()` | Danh sách theo thứ tự dòng |
| `searchEmployees(keyword)` | Không hỗ trợ | `search(keyword)` | Các học viên có trường chứa từ khóa |
| `filterEmployees(criteria)` | Không hỗ trợ | `filter(criteria)` | Các học viên khớp mọi tiêu chí có giá trị |

**Quyền tra cứu.** `employeeRequest_(action, publicForm = false)` tạo Service và chuyển kết quả `Employee` thành đối tượng thuần. Ba hàm kiểm tra và lưu truyền `publicForm = true`. Với ba hàm tra cứu, email từ `Session.getActiveUser()` phải có giá trị và trùng email từ `Session.getEffectiveUser()`. [Manifest](../../appsscript.json) cấu hình Web App chạy bằng tài khoản triển khai.

**Yêu cầu HTTP.** `parseEmployeePost_(body)` nhận JSON qua `text/plain` hoặc `application/json`, giới hạn 64 KiB. `action` phải là chuỗi và `data` phải là đối tượng. `handleEmployeePost_(body)` chỉ tiếp nhận ba thao tác công khai trong bảng trên.

**Cách đọc kết quả.** HTML Service trả kết quả trực tiếp qua callback. HTTP bọc kết quả trong `{ success, data }` hoặc `{ success, error }`. Khi kiểm tra biểu mẫu, `success = true` cho biết server đã xử lý yêu cầu. Giao diện vẫn phải kiểm tra `data.valid` và `data.errors`. Bước kiểm tra định dạng chưa tra cứu mã trùng trong bảng.

## 3. Mô-đun `employee/`

### 3.1. `model/` — Dữ liệu của một học viên

[Employee.gs](../employee/model/Employee.gs) định nghĩa `Employee`, `EmployeeError` và các hàm chuẩn hóa dùng chung. `EMPLOYEE_FIELDS_` quy định thứ tự năm trường. Repository quyết định vị trí cột đầu tiên trên bảng.

| Trường kiểu chuỗi | Getter | Tiêu đề | Cột khi có STT | Cột khi không có STT |
| --- | --- | --- | --- | --- |
| `employeeId` | `getEmployeeId()` | Mã nhân viên | B | A |
| `fullName` | `getFullName()` | Họ tên | C | B |
| `phoneNumber` | `getPhoneNumber()` | Số điện thoại | D | C |
| `subject` | `getSubject()` | Môn học | E | D |
| `regiment` | `getRegiment()` | Trung đoàn | F | E |

- `constructor(data)` chỉ lấy năm trường đã khai báo. Giá trị thiếu hoặc sai kiểu trở thành chuỗi rỗng để Validator kiểm tra. `Object.freeze(this)` ngăn việc thêm hoặc sửa thuộc tính trực tiếp trên đối tượng. `employeeData_` là một `WeakMap` lưu dữ liệu riêng của từng đối tượng.
- `toRow()` tạo mảng mới theo thứ tự trên. `toJSON()` tạo bản sao có tên trường cho Validator và Controller.
- `employeeText_(value)` chuẩn hóa Unicode về NFC, loại khoảng trắng hai đầu và gộp khoảng trắng liên tiếp. `employeeKey_(value)` chuyển kết quả sang chữ thường, giữ nguyên dấu tiếng Việt để so sánh.
- `EmployeeError(message, code, fields)` mang thông báo, mã lỗi và lỗi theo trường nếu có. Các thông tin này thuộc ngoại lệ. Đối tượng học viên chỉ có năm trường, không chứa STT, UUID hay thời gian lưu.

### 3.2. `service/` — Xử lý nghiệp vụ

[EmployeeService.gs](../employee/service/EmployeeService.gs) điều phối việc chuẩn hóa, kiểm tra và truy cập dữ liệu. Hàm khởi tạo nhận `repository` và `validator`, mặc định dùng `EmployeeRepository` và `EmployeeValidator`.

| Phương thức | Chức năng |
| --- | --- |
| `normalize(employeeData)` | Chọn năm trường. Dùng tên cũ `employeeCode` khi thiếu `employeeId`. Bỏ khoảng trắng, dấu chấm và gạch nối trong số điện thoại nếu các dấu phân cách nằm đúng vị trí. |
| `validateField(field, value)` | Kiểm tra tên trường, ánh xạ `employeeCode` sang `employeeId`, chuẩn hóa và kiểm tra riêng ô đang nhập. |
| `validateInput(employeeData)` | Tạo `Employee` từ dữ liệu đã chuẩn hóa, sau đó thu thập lỗi của cả biểu mẫu. Hai hàm kiểm tra đều chạy trước khi truy cập Sheets. |
| `save(employeeData)` | Kiểm tra lại dữ liệu tại server, lấy khóa, kiểm tra trùng, ghi một học viên và trả về đối tượng vừa lưu. |
| `checkDuplicate(employee)` | Tra cứu bằng `findByEmployeeId()`. Mã nhân viên là tiêu chí xác định trùng. Hai người cùng họ tên vẫn có thể có mã khác nhau. |
| `getAll()` | Lấy danh sách từ `repository.findAll()`. |
| `search(keyword)` | Tìm chuỗi con trong bất kỳ trường nào, bỏ qua hoa thường. Từ khóa trống trả về toàn bộ danh sách. |
| `filter(criteria)` | Bỏ qua giá trị trống, so khớp chính xác đồng thời các tiêu chí còn lại. Từ chối tên trường lạ hoặc giá trị sai kiểu. |

Ví dụ, `search("toán")` có thể tìm thấy môn **Toán nâng cao**. Với `filter({ subject: "Toán" })`, môn đó không khớp vì bộ lọc so sánh toàn bộ giá trị sau chuẩn hóa.

### 3.3. `validator/` — Kiểm tra dữ liệu tại server

[EmployeeValidator.gs](../employee/validator/EmployeeValidator.gs) dùng chung một bộ quy tắc cho lúc nhập và lúc lưu. `inspect(data, fields)` trả `{ valid, errors }` để giao diện có thể hiện nhiều lỗi cùng lúc. `validate(employee)` kiểm tra đủ năm trường khi lưu và ném `VALIDATION_ERROR` nếu có lỗi.

| Phương thức | Quy tắc |
| --- | --- |
| `validateText_(value, label, minLength)` | Kiểm tra trường bắt buộc, độ dài tối thiểu và sự hiện diện của chữ hoặc số. Từ chối chuỗi bắt đầu bằng `=` và ký tự điều khiển hoặc định dạng ẩn. |
| `validateEmployeeId(id)` | Ít nhất hai ký tự, bắt đầu bằng chữ hoặc số. Cho phép thêm dấu chấm, gạch dưới, gạch nối và gạch chéo. |
| `validateFullName(name)` | Ít nhất hai ký tự. Hỗ trợ chữ có dấu, khoảng trắng, dấu chấm, gạch nối và nháy đơn giữa các phần tên. |
| `validatePhoneNumber(phone)` | Bắt đầu bằng `0` hoặc `+84`, theo sau là 9 hoặc 10 chữ số. |
| `validateSubject(subject)` | Môn học phải qua `validateText_()` với độ dài tối thiểu một ký tự. |
| `validateRegiment(regiment)` | Trung đoàn có thể là tên hoặc số hiệu, áp dụng cùng quy tắc văn bản như môn học. |

### 3.4. `repository/` — Đọc và ghi tab `Data`

[EmployeeRepository.gs](../employee/repository/EmployeeRepository.gs) tập trung các thao tác đọc và ghi học viên. Mỗi đối tượng Repository giữ lại tab đã kiểm tra trong `sheet_` và vị trí cột mã nhân viên trong `firstColumn_` để dùng lại trong cùng yêu cầu.

| Phương thức | Chức năng |
| --- | --- |
| `getSheet()` | Ưu tiên `DEPLOYED_SPREADSHEET_ID_`, sau đó tra thuộc tính `SPREADSHEET_ID` hoặc dùng bảng đang hoạt động nếu thiếu ID. Đối chiếu tên và `gid` của tab, rồi xác định bố cục. |
| `resolveFirstColumn_(sheet)` | Đối chiếu cả năm tiêu đề theo thứ tự. Trả `2` khi mã nằm ở B, `1` khi mã nằm ở A. Báo `INVALID_SHEET_HEADER` nếu không nhận diện được bố cục. |
| `findAll()` | Đọc năm cột theo lô từ dòng 2, bỏ qua dòng trống mã và tạo danh sách `Employee`. |
| `findByEmployeeId(id)` | Đọc cột mã, tìm lần khớp đầu tiên sau chuẩn hóa rồi đọc năm ô của dòng tương ứng. Trả `null` khi không tìm thấy. |
| `findByFullName(name)` | Trả tất cả học viên có họ tên khớp chính xác sau chuẩn hóa. |
| `findBySubject(subject)` | Trả các học viên có môn học khớp chính xác sau chuẩn hóa. |
| `findByRegiment(regiment)` | Trả các học viên thuộc trung đoàn khớp chính xác sau chuẩn hóa. |
| `nextRow_(sheet, lastRow)` | Chọn dòng để ghi. Có thể dùng lại dãy dòng cuối chỉ chứa công thức STT nếu B–F không có giá trị hoặc công thức. Giữ nguyên dòng đã nhập dở. |
| `append(employee)` | Tạo tiêu đề khi tab trống, mở rộng số dòng nếu cần và định dạng năm ô dữ liệu thành văn bản để giữ số 0 đầu. Ghi bằng `setValues()` rồi gọi `SpreadsheetApp.flush()`. |
| `fromRow_(row)` | Ánh xạ năm giá trị đã đọc theo `EMPLOYEE_FIELDS_` để tạo lại `Employee`. |

**Cách xử lý STT.** Với năm tiêu đề ở B–F, ô A1 có thể là `STT`, `Số thứ tự` hoặc để trống. Repository thêm công thức `=ROW()-1` vào cột A của dòng mới và giữ nguyên công thức nếu dòng đã đánh số sẵn. Khi năm tiêu đề nằm ở A–E, Repository ghi trực tiếp vào A–E. Cả hai bố cục đều chấp nhận tên trường tiếng Anh hoặc nhãn tiếng Việt trong `EMPLOYEE_LABELS_`, kể cả cách viết `Họ và tên` cho trường `fullName`.

## 4. Luồng lưu và vị trí xử lý lỗi

1. **Nhận yêu cầu.** Controller chuyển dữ liệu từ biểu mẫu vào `EmployeeService.save()`.
2. **Chuẩn hóa và kiểm tra.** Service gọi `normalize()`, tạo `Employee` và gọi `validator.validate()`. Nếu có lỗi, yêu cầu dừng trước khi mở bảng tính.
3. **Kiểm tra trùng trong lúc giữ khóa.** Service dùng `LockService.getScriptLock()` và chờ tối đa 10 giây. Khi lấy được khóa, `checkDuplicate()` yêu cầu Repository kiểm tra tab, tiêu đề và cột mã.
4. **Ghi dữ liệu.** Nếu mã chưa tồn tại, `append()` chọn dòng, xử lý STT và ghi năm trường. Service giải phóng khóa trong `finally`, kể cả khi tra cứu hoặc ghi gặp lỗi.
5. **Xác nhận.** Controller trả năm trường đã chuẩn hóa. Giao diện kiểm tra đủ năm chuỗi và đối chiếu mã nhân viên trước khi báo thành công.

| Mã lỗi | Nơi phát sinh hoặc xử lý | Ý nghĩa |
| --- | --- | --- |
| `BAD_REQUEST` | HTTP Controller hoặc Service | Sai cấu trúc yêu cầu, thao tác không được hỗ trợ hoặc tên trường kiểm tra không hợp lệ. |
| `VALIDATION_ERROR` | Validator | Dữ liệu không đạt quy tắc khi lưu. HTTP trả lỗi từng ô trong `error.fields`. |
| `BUSY` | Service | Hết thời gian chờ khóa. Yêu cầu chưa vào bước ghi. |
| `DUPLICATE_EMPLOYEE_ID` | Service | Mã nhân viên đã tồn tại. |
| `INVALID_SHEET_HEADER` | Repository | Tiêu đề không khớp A–E hoặc B–F. Yêu cầu dừng trước khi ghi. |
| `SERVER_ERROR` | HTTP Controller | Phản hồi chung cho lỗi nội bộ hoặc lỗi thiếu mã công khai. Cần kiểm tra kết quả trước khi gửi lại. |

Với `google.script.run`, `employeeRequest_()` đưa ba mã `BUSY`, `DUPLICATE_EMPLOYEE_ID` và `INVALID_SHEET_HEADER` vào thông báo ngoại lệ để giao diện nhận biết qua `withFailureHandler`.

## 5. Công cụ đóng gói và kiểm thử

### 5.1. `tools/build.cjs`

[build.cjs](../tools/build.cjs) nhận lệnh từ [package.json](../../package.json) ở thư mục gốc. Hai đầu ra có mục đích riêng. `dist/web/` chứa website tĩnh. `dist/apps-script/` chứa gói dành cho Apps Script.

| Hàm | Trách nhiệm |
| --- | --- |
| `read()`, `localSettings()` | Đọc tệp UTF-8, chuẩn hóa xuống dòng và nạp cấu hình JSON cục bộ nếu có. |
| `resolveWebAppUrl()` | Ưu tiên `APPS_SCRIPT_URL`. Trên Vercel Production, thiếu biến này sẽ dừng build. Ở môi trường khác, có thể lấy URL từ `front-end/api.local.json`. |
| `deploymentConfig()` | Đọc `.clasp.json` và `deployment.local.json`. Khi chuẩn bị cho clasp, kiểm tra thư mục đích, ID dự án, ID bảng tính và ID tab. |
| `webFiles()` | Chọn tài nguyên tĩnh, kiểm tra URL Web App và gắn URL vào JavaScript của bản web. |
| `buildFrontend()` | Nhúng CSS và JavaScript vào HTML, mã hóa HTML và CSS của các trang thành Data URL để Router tải được trong HTML Service. |
| `backendFiles()` | Ghép manifest, HTML, mã `.gs` và tệp cấu hình sinh tự động. `backend/core/DeploymentConfig.gs` trong gói đầu ra cung cấp `DEPLOYED_SPREADSHEET_ID_` và `EMPLOYEE_TAB_` cho Repository. |
| `writeFiles()`, `run()` | Chọn tác vụ `web`, `backend`, `build` hoặc `prepare`, kiểm tra thư mục đầu ra và ghi các tệp thuộc gói. |

### 5.2. `tests/`

| Tệp | Phạm vi |
| --- | --- |
| [runtime.cjs](../tests/runtime.cjs) | `createRuntime()` chạy mã Apps Script bằng `node:vm` với bảng tính, khóa, tài khoản và dịch vụ Google mô phỏng. Hàm `post()` tạo sự kiện cho `doPost()`. |
| [employee.test.cjs](../tests/employee.test.cjs) | Kiểm tra chuẩn hóa, dữ liệu sai, mã trùng, quyền tra cứu, thứ tự ghi và nhả khóa, hai bố cục cột và công thức STT. |
| [http.test.cjs](../tests/http.test.cjs) | Kiểm tra giới hạn POST, lỗi JSON, danh sách thao tác được phép, khóa bận và cách ẩn lỗi lưu trữ. |
| [web.test.cjs](../tests/web.test.cjs) | `formRuntime()` mô phỏng thao tác trên biểu mẫu qua HTML Service hoặc HTTP. Kiểm tra bấm Lưu hai lần, báo lỗi, giữ dữ liệu khi thất bại và xác nhận đúng học viên. |
| [build.test.cjs](../tests/build.test.cjs) | Kiểm tra tài nguyên web, nội dung HTML Service, thành phần gói Apps Script và cấu hình URL trên Vercel. |

### 5.3. Điểm chưa đồng bộ với cấu trúc thư mục

> **Đường dẫn đóng gói.** Trong `build.cjs`, danh sách `scriptFolders` vẫn đặt `controller`, `model`, `repository`, `service` và `validator` trực tiếp dưới `backend/`. Mã nguồn hiện đặt cả năm thư mục này dưới `backend/employee/`. Thư mục `backend/core/` vẫn nằm ở cấp cũ.

Khi tạo gói, `backendFiles()` đọc từng thư mục bằng `fs.readdirSync()` và dừng với `ENOENT` tại `backend/controller/`. Cả bốn tệp kiểm thử đều nạp `runtime.cjs`, nơi gọi `backendFiles(config)` ngay khi khởi tạo. Vì vậy, các ca kiểm thử chưa chạy được đến phần kiểm tra nghiệp vụ. Lệnh `npm run build:web` chỉ tạo giao diện tĩnh nên đi theo nhánh riêng.

Khi đồng bộ công cụ đóng gói với cây thư mục ở mục 1, cần đối chiếu cả danh sách thư mục nguồn và quy tắc kiểm tra đường dẫn tệp `.gs` trong `build.test.cjs` nếu gói đầu ra cũng giữ thêm cấp `employee/`.
