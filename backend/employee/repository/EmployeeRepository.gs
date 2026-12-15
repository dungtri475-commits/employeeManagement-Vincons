const EMPLOYEE_LABELS_ = Object.freeze([
  "Mã nhân viên",
  "Họ tên", 
  "Số điện thoại", 
  "Môn học", 
  "Trung đoàn"
  ]);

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

    this.firstColumn_ = this.resolveFirstColumn_(sheet);
    this.sheet_ = sheet;
    return sheet;
  }

  /** Xác định cột mã theo cả năm tiêu đề. Chỉ chấp nhận cột A trống hoặc có nhãn STT khi dùng B:F. */
  resolveFirstColumn_(sheet) {
    const width = Math.min(sheet.getMaxColumns(), EMPLOYEE_FIELDS_.length + 1);
    if (width >= EMPLOYEE_FIELDS_.length) {
      if (!sheet.getLastRow()) return width > EMPLOYEE_FIELDS_.length ? 2 : 1;
      const header = sheet.getRange(1, 1, 1, width).getDisplayValues()[0].map(employeeKey_);
      const matches = offset => EMPLOYEE_FIELDS_.every((field, index) => {
        const cell = header[offset + index];
        return cell === employeeKey_(field) || cell === employeeKey_(EMPLOYEE_LABELS_[index]) ||
          (index === 1 && cell === "họ và tên");
      });
      if (["", "stt", "số thứ tự"].includes(header[0]) && matches(1)) return 2;
      if (matches(0)) return 1;
    }
    throw new EmployeeError("Tiêu đề năm cột học viên trong Data không hợp lệ.", "INVALID_SHEET_HEADER");
  }

  /**
   * Đọc năm cột học viên từ dòng thứ hai trong một lần, bỏ qua dòng trống mã nhân viên.
   * @returns {Employee[]} Danh sách theo thứ tự trên trang tính, có thể là mảng rỗng.
   */
  findAll() {
    const sheet = this.getSheet();
    const count = sheet.getLastRow() - 1;
    if (count <= 0) return [];

    return sheet.getRange(2, this.firstColumn_, count, EMPLOYEE_FIELDS_.length).getDisplayValues()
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

    // Chỉ đọc thêm cả dòng khi tìm thấy mã tương ứng trong cột mã.
    const index = sheet.getRange(2, this.firstColumn_, count, 1).getDisplayValues()
      .findIndex(row => employeeKey_(row[0]) === key);
    if (index < 0) return null;
    const row = sheet.getRange(index + 2, this.firstColumn_, 1, EMPLOYEE_FIELDS_.length).getDisplayValues()[0];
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
   * Chỉ tái sử dụng các dòng cuối có đúng công thức STT và toàn bộ B:F trống.
   * Giữ nguyên cả dòng nhập dở và công thức có kết quả hiển thị rỗng.
   */
  nextRow_(sheet, lastRow) {
    if (lastRow < 2) return 2;
    const width = EMPLOYEE_FIELDS_.length;
    if (this.firstColumn_ === 1 || !sheet.getRange(lastRow, 2, 1, width).isBlank()) return lastRow + 1;

    const range = sheet.getRange(2, 1, lastRow - 1, width + 1);
    const values = range.getValues();
    const formulas = range.getFormulas();
    let row = lastRow + 1;
    for (let i = values.length - 1; i >= 0; i--) {
      if (!/^=ROW\(\)-1$/i.test(formulas[i][0]) ||
          values[i].slice(1).some(value => value !== "") || formulas[i].slice(1).some(Boolean)) break;
      row = i + 2;
    }
    return row;
  }

  /**
   * Ghi năm trường dưới dạng văn bản trong một lần setValues. Chỉ sinh STT
   * cho dòng mới của bố cục B:F. Không đưa STT vào đối tượng Employee.
   */
  append(employee) {
    const sheet = this.getSheet();
    const lastRow = sheet.getLastRow();
    const row = this.nextRow_(sheet, lastRow);
    const capacity = sheet.getMaxRows();
    if (row > capacity) sheet.insertRowsAfter(capacity, row - capacity);

    const addOrdinal = this.firstColumn_ === 2 && row > lastRow;
    const values = employee.toRow();
    const rows = [values];
    if (addOrdinal) {
      values.unshift("=ROW()-1");
      sheet.getRange(row, 1).setNumberFormat("0");
    }
    if (!lastRow) rows.unshift(addOrdinal ? ["STT", ...EMPLOYEE_LABELS_] : EMPLOYEE_LABELS_.slice());

    // Bảo toàn số 0 đầu mã và số điện thoại, kể cả khi dùng bảng cũ A:E.
    sheet.getRange(row, this.firstColumn_, 1, EMPLOYEE_FIELDS_.length).setNumberFormat("@");
    sheet.getRange(lastRow ? row : 1, addOrdinal ? 1 : this.firstColumn_, rows.length, values.length)
      .setValues(rows);
    SpreadsheetApp.flush();
  }

  /**
   * Ánh xạ từng ô của một dòng sang tên trường theo cùng thứ tự với Employee.toRow().
   * @param {string[]} row Giá trị hiển thị của năm ô dữ liệu, bỏ qua STT.
   * @returns {Employee} Đối tượng đại diện cho dòng vừa đọc.
   */
  fromRow_(row) {
    const data = {};
    EMPLOYEE_FIELDS_.forEach((field, index) => { data[field] = row[index]; });
    return new Employee(data);
  }
}
