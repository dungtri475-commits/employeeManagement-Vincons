const EMPLOYEE_LABELS_ = Object.freeze([
  "Thời gian",
  "STT",
  "Trung đoàn",
  "Mã nhân viên",
  "Họ tên",
  "Môn học",
  "Bậc nghề",
  "Số điện thoại",
]);

const EMPLOYEE_COLUMNS_ = Object.freeze({
  SUBMITTED_AT: 1,
  ORDINAL: 2,
  REGIMENT: 3,
  EMPLOYEE_ID: 4,
  FULL_NAME: 5,
  CLASS_CODE: 6,
  SKILL_LEVEL: 7,
  PHONE_NUMBER: 8,
});

// C:H chứa sáu giá trị nghiệp vụ, trong đó F gộp môn học, khóa đào tạo và lớp.
const EMPLOYEE_DATA_WIDTH_ = EMPLOYEE_COLUMNS_.PHONE_NUMBER - EMPLOYEE_COLUMNS_.REGIMENT + 1;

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

    this.assertHeader_(sheet);
    this.sheet_ = sheet;
    return sheet;
  }

  /** Chỉ cho phép tự tạo tiêu đề khi Data hoàn toàn trống và có đủ tám cột. */
  assertHeader_(sheet) {
    const width = EMPLOYEE_LABELS_.length;
    if (sheet.getMaxColumns() < width) {
      throw new EmployeeError("Trang tính Data không đủ tám cột.", "INVALID_SHEET_HEADER");
    }
    if (sheet.getLastRow() === 0) return;

    const header = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    const valid = EMPLOYEE_LABELS_.every((label, index) =>
      employeeKey_(header[index]) === employeeKey_(label)
    );
    if (!valid) {
      throw new EmployeeError("Cấu trúc tám cột trong Data không hợp lệ.", "INVALID_SHEET_HEADER");
    }
  }

  /**
   * Đọc các cột C:H từ dòng thứ hai trong một lần, bỏ qua dòng trống mã nhân viên ở D.
   * @returns {Employee[]} Danh sách theo thứ tự trên trang tính, có thể là mảng rỗng.
   */
  findAll() {
    const sheet = this.getSheet();
    const count = sheet.getLastRow() - 1;
    if (count <= 0) return [];

    const idIndex = EMPLOYEE_COLUMNS_.EMPLOYEE_ID - EMPLOYEE_COLUMNS_.REGIMENT;
    return sheet.getRange(2, EMPLOYEE_COLUMNS_.REGIMENT, count, EMPLOYEE_DATA_WIDTH_).getDisplayValues()
      .filter(row => row[idIndex].trim() !== "")
      .map(row => this.fromRow_(row));
  }

  /** Tìm số dòng của mã nhân viên trong cột D, trả null nếu chưa có mã. */
  findEmployeeRow_(id) {
    const key = employeeKey_(id);
    if (!key) return null;
    const sheet = this.getSheet();
    const count = sheet.getLastRow() - 1;
    if (count <= 0) return null;

    const index = sheet.getRange(2, EMPLOYEE_COLUMNS_.EMPLOYEE_ID, count, 1).getDisplayValues()
      .findIndex(row => employeeKey_(row[0]) === key);
    return index < 0 ? null : index + 2;
  }

  /** Kiểm tra trùng chỉ theo mã, kể cả khi cột F của dòng cũ chưa có mã lớp chuẩn. */
  existsByEmployeeId(id) {
    return this.findEmployeeRow_(id) !== null;
  }

  /** Chỉ đọc và tách mã lớp khi cần trả về toàn bộ thông tin học viên. */
  findByEmployeeId(id) {
    const rowNumber = this.findEmployeeRow_(id);
    if (rowNumber === null) return null;
    const row = this.getSheet().getRange(rowNumber, EMPLOYEE_COLUMNS_.REGIMENT, 1, EMPLOYEE_DATA_WIDTH_)
      .getDisplayValues()[0];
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
   * Chỉ tái sử dụng các dòng cuối có riêng công thức STT ở B.
   * Bảo toàn cả dữ liệu nhập dở và công thức đang hiển thị rỗng ở A hoặc C:H.
   */
  nextRow_(sheet, lastRow) {
    if (lastRow < 2) return 2;
    if (!sheet.getRange(lastRow, EMPLOYEE_COLUMNS_.EMPLOYEE_ID).isBlank()) return lastRow + 1;

    const range = sheet.getRange(2, 1, lastRow - 1, EMPLOYEE_LABELS_.length);
    const values = range.getValues();
    const formulas = range.getFormulas();
    const ordinalIndex = EMPLOYEE_COLUMNS_.ORDINAL - 1;
    let row = lastRow + 1;
    for (let i = values.length - 1; i >= 0; i--) {
      if (!/^=ROW\(\)-1$/i.test(formulas[i][ordinalIndex])) break;
      const hasOtherData = values[i].some((value, column) =>
        column !== ordinalIndex && (value !== "" || formulas[i][column] !== "")
      );
      if (hasOtherData) break;
      row = i + 2;
    }
    return row;
  }

  /**
   * Ghi thời gian nhận yêu cầu, STT và dữ liệu C:H trong một lần setValues.
   * @param {Employee} employee Học viên đã qua kiểm tra.
   * @param {Date} submittedAt Thời điểm Service nhận yêu cầu lưu.
   */
  append(employee, submittedAt) {
    const sheet = this.getSheet();
    const lastRow = sheet.getLastRow();
    const row = this.nextRow_(sheet, lastRow);
    const capacity = sheet.getMaxRows();
    if (row > capacity) sheet.insertRowsAfter(capacity, row - capacity);

    const rows = [[submittedAt, "=ROW()-1", ...employee.toRow()]];
    if (lastRow === 0) rows.unshift(EMPLOYEE_LABELS_.slice());

    sheet.getRange(row, EMPLOYEE_COLUMNS_.SUBMITTED_AT).setNumberFormat("dd/mm/yyyy hh:mm:ss");
    sheet.getRange(row, EMPLOYEE_COLUMNS_.ORDINAL).setNumberFormat("0");
    // Giữ nguyên số 0 đầu trung đoàn, mã nhân viên và số điện thoại.
    sheet.getRange(row, EMPLOYEE_COLUMNS_.REGIMENT, 1, EMPLOYEE_DATA_WIDTH_).setNumberFormat("@");
    sheet.getRange(lastRow === 0 ? 1 : row, 1, rows.length, EMPLOYEE_LABELS_.length).setValues(rows);
    SpreadsheetApp.flush();
  }

  /**
   * Tách mã lớp ở F thành môn học, khóa đào tạo và lớp khi đọc C:H.
   * Với dòng cũ thiếu mã lớp, giữ trống cả ba trường đến khi có dữ liệu.
   * @param {string[]} row Giá trị hiển thị của sáu ô từ C đến H.
   * @returns {Employee} Học viên tương ứng với dòng vừa đọc.
   */
  fromRow_(row) {
    const [regiment, employeeId, fullName, classCode, skillLevel, phoneNumber] = row;
    const parts = classCode ? classCode.split(".") : [];
    const [prefix, subject, trainingCourse, classNumber] = parts;

    if (classCode && (
      parts.length !== 4 ||
      prefix !== EMPLOYEE_CLASS_PREFIX_ ||
      !EMPLOYEE_SUBJECTS_.includes(subject) ||
      !EMPLOYEE_DIGITS_.test(trainingCourse) ||
      !EMPLOYEE_DIGITS_.test(classNumber)
    )) {
      throw new EmployeeError("Mã lớp trong Data không hợp lệ.", "INVALID_CLASS_CODE");
    }

    return new Employee({
      regiment,
      employeeId,
      fullName,
      subject,
      trainingCourse,
      classNumber,
      skillLevel,
      phoneNumber,
    });
  }
}
