// Thứ tự năm trường cũng là thứ tự các cột từ A đến E trong Data.
const EMPLOYEE_FIELDS_ = Object.freeze([
  "employeeId",
  "fullName",
  "phoneNumber",
  "subject",
  "regiment",
]);

// WeakMap giữ dữ liệu riêng của từng đối tượng, chỉ các phương thức bên dưới đọc trực tiếp.
const employeeData_ = new WeakMap();

/** Đánh dấu lỗi nghiệp vụ có thông báo mà Controller có thể trả cho người dùng. */
class EmployeeError extends Error {
  /** Gắn mã lỗi và lỗi từng ô vào ngoại lệ, tách biệt với năm thuộc tính của Employee. */
  constructor(message, code, fields) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

/** Biểu diễn một học viên bằng năm trường văn bản dùng chung cho biểu mẫu và Sheets. */
class Employee {
  /**
   * Sao chép các trường được phép và thay giá trị thiếu hoặc sai kiểu bằng chuỗi rỗng.
   * EmployeeValidator sẽ kiểm tra các giá trị này trước khi lưu.
   * @param {Object} data Dữ liệu do Service chuẩn hóa hoặc Repository đọc từ một dòng.
   */
  constructor(data) {
    const fields = {};
    for (const key of EMPLOYEE_FIELDS_) {
      fields[key] = typeof data[key] === "string" ? data[key] : "";
    }
    employeeData_.set(this, fields);
    Object.freeze(this);
  }

  /** Trả mã nhân viên dạng chuỗi để giữ nguyên các số 0 ở đầu mã. */
  getEmployeeId() {
    return employeeData_.get(this).employeeId;
  }

  /** Trả họ và tên đầy đủ của học viên. */
  getFullName() {
    return employeeData_.get(this).fullName;
  }

  /** Trả số điện thoại dạng chuỗi, giữ nguyên tiền tố 0 hoặc +84. */
  getPhoneNumber() {
    return employeeData_.get(this).phoneNumber;
  }

  /** Trả môn học của học viên. */
  getSubject() {
    return employeeData_.get(this).subject;
  }

  /** Trả trung đoàn của học viên. */
  getRegiment() {
    return employeeData_.get(this).regiment;
  }

  /**
   * Chuyển học viên thành một dòng theo thứ tự cột đã khai báo trong EMPLOYEE_FIELDS_.
   * @returns {string[]} Mảng mới để Repository ghi vào các cột A đến E.
   */
  toRow() {
    const fields = employeeData_.get(this);
    return EMPLOYEE_FIELDS_.map(key => fields[key]);
  }

  /**
   * Tạo bản sao năm trường để kiểm tra hoặc gửi về giao diện.
   * Thay đổi bản sao không ảnh hưởng đến dữ liệu bên trong Employee.
   * @returns {Object} Đối tượng thuần có thể chuyển thành JSON.
   */
  toJSON() {
    return { ...employeeData_.get(this) };
  }
}

/**
 * Chuẩn hóa Unicode về NFC, bỏ khoảng trắng hai đầu và gộp các khoảng trắng liên tiếp.
 * @param {*} value Giá trị cần chuẩn hóa.
 * @returns {string} Văn bản đã chuẩn hóa hoặc chuỗi rỗng nếu đầu vào sai kiểu.
 */
function employeeText_(value) {
  return typeof value === "string" ? value.normalize("NFC").trim().replace(/\s+/g, " ") : "";
}

/** Tạo khóa so sánh bằng chữ thường, giữ dấu tiếng Việt khi tìm kiếm và kiểm tra trùng. */
function employeeKey_(value) {
  return employeeText_(value).toLowerCase();
}
