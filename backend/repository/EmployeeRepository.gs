/** Chuyển đổi giữa các dòng trong trang tính Data và đối tượng Employee. */
class EmployeeRepository {
  /**
   * Bản triển khai dùng ID của bảng tính liên kết. Khi chạy mã nguồn chưa đóng gói,
   * dùng SPREADSHEET_ID hoặc bảng tính đang hoạt động trong trình chỉnh sửa.
   * Kiểm tra tiêu đề khi đã có dữ liệu rồi giữ lại trang tính cho các lần gọi trên cùng Repository.
   * @returns {GoogleAppsScript.Spreadsheet.Sheet} Trang tính Data.
   * @throws {EmployeeError} Khi thiếu bảng tính, sai tab hoặc sai tiêu đề cột.
   */
  getSheet() {
    if (this.sheet_) return this.sheet_;

    const id = typeof DEPLOYED_SPREADSHEET_ID_ === "string"
      ? DEPLOYED_SPREADSHEET_ID_
      : PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");

    const spreadsheet = id
      ? SpreadsheetApp.openById(id)
      : SpreadsheetApp.getActiveSpreadsheet();

    if (!spreadsheet) throw new EmployeeError("Chưa cấu hình SPREADSHEET_ID.");

    const sheet = spreadsheet.getSheetByName(EMPLOYEE_TAB_.name);
    if (!sheet || sheet.getSheetId() !== EMPLOYEE_TAB_.gid) {
      throw new EmployeeError("Không tìm thấy đúng trang tính Data.");
    }

    if (sheet.getLastRow() > 0) {
      const labels = ["Mã nhân viên", "Họ tên", "Số điện thoại", "Môn học", "Trung đoàn"];
      const header = sheet.getRange(1, 1, 1, EMPLOYEE_FIELDS_.length).getDisplayValues()[0];
      const valid = header.every((cell, index) =>
        employeeKey_(cell) === employeeKey_(EMPLOYEE_FIELDS_[index]) ||
        employeeKey_(cell) === employeeKey_(labels[index]) ||
        (index === 1 && employeeKey_(cell) === "họ và tên")
      );
      if (!valid) throw new EmployeeError("Tiêu đề các cột A:E của Data không hợp lệ.");
    }

    this.sheet_ = sheet;
    return sheet;
  }

  /**
   * Đọc các cột A đến E từ dòng thứ hai trong một lần, bỏ qua dòng trống mã nhân viên.
   * @returns {Employee[]} Danh sách theo thứ tự trên trang tính, có thể là mảng rỗng.
   */
  findAll() {
    const sheet = this.getSheet();
    const count = sheet.getLastRow() - 1;
    if (count <= 0) return [];

    return sheet.getRange(2, 1, count, EMPLOYEE_FIELDS_.length).getDisplayValues()
      .filter(row => row[0].trim() !== "")
      .map(row => this.fromRow_(row));
  }

  /**
   * Tìm lần xuất hiện đầu tiên của mã sau khi chuẩn hóa khoảng trắng và chữ hoa, chữ thường.
   * @param {string} id Mã nhân viên cần tra cứu.
   * @returns {Employee|null} Học viên tìm được hoặc null nếu mã trống hay chưa tồn tại.
   */
  findByEmployeeId(id) {
    const key = employeeKey_(id);
    if (!key) return null;
    const sheet = this.getSheet();
    const count = sheet.getLastRow() - 1;
    if (count <= 0) return null;

    // Chỉ đọc thêm cả dòng khi tìm thấy mã tương ứng trong cột A.
    const index = sheet.getRange(2, 1, count, 1).getDisplayValues()
      .findIndex(row => employeeKey_(row[0]) === key);
    if (index < 0) return null;
    const row = sheet.getRange(index + 2, 1, 1, EMPLOYEE_FIELDS_.length).getDisplayValues()[0];
    return this.fromRow_(row);
  }

  /** Trả tất cả học viên có họ tên khớp hoàn toàn sau khi chuẩn hóa, kể cả người trùng tên. */
  findByFullName(name) {
    const key = employeeKey_(name);
    return this.findAll().filter(employee => employeeKey_(employee.getFullName()) === key);
  }

  /** Lấy học viên có môn học khớp chính xác với tên môn đã chuẩn hóa. */
  findBySubject(subject) {
    const key = employeeKey_(subject);
    return this.findAll().filter(employee => employeeKey_(employee.getSubject()) === key);
  }

  /** Lấy học viên thuộc trung đoàn được chỉ định sau khi chuẩn hóa tên trung đoàn. */
  findByRegiment(regiment) {
    const key = employeeKey_(regiment);
    return this.findAll().filter(employee => employeeKey_(employee.getRegiment()) === key);
  }

  /**
   * Ghi học viên vào cuối Data, thêm tiêu đề nếu trang tính trống và mở rộng
   * số dòng khi cần. Hoàn tất thao tác ghi trước khi Service nhả khóa.
   * @param {Employee} employee Học viên đã được kiểm tra dữ liệu và mã trùng.
   */
  append(employee) {
    const sheet = this.getSheet();
    const lastRow = sheet.getLastRow();
    const rows = lastRow === 0
      ? [EMPLOYEE_FIELDS_.slice(), employee.toRow()]
      : [employee.toRow()];
    const capacity = sheet.getMaxRows();
    if (lastRow + rows.length > capacity) {
      sheet.insertRowsAfter(capacity, lastRow + rows.length - capacity);
    }

    // Định dạng văn bản giữ nguyên số 0 đầu mã và tiền tố quốc tế của số điện thoại.
    sheet.getRange(lastRow + 1, 1, rows.length, EMPLOYEE_FIELDS_.length)
      .setNumberFormat("@")
      .setValues(rows);
    SpreadsheetApp.flush();
  }

  /**
   * Ánh xạ từng ô của một dòng sang tên trường theo cùng thứ tự với Employee.toRow().
   * @param {string[]} row Giá trị hiển thị của năm ô từ cột A đến E.
   * @returns {Employee} Đối tượng đại diện cho dòng vừa đọc.
   */
  fromRow_(row) {
    const data = {};
    EMPLOYEE_FIELDS_.forEach((field, index) => { data[field] = row[index]; });
    return new Employee(data);
  }
}
