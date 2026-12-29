// Các trường của biểu mẫu. Thứ tự cột trong Data do toRow() và Repository xác định.
const EMPLOYEE_FIELDS_ = Object.freeze([
  "regiment",
  "employeeId",
  "fullName",
  "subject",
  "trainingCourse",
  "classNumber",
  "skillLevel",
  "phoneNumber",
]);

// ma mat dinh cho ma lop la can gio viet tac la CG
const EMPLOYEE_CLASS_PREFIX_ = "CG";

// trung doan
const EMPLOYEE_REGIMENTS_ = Object.freeze(["04", "08"]);

// mon hoc
const EMPLOYEE_SUBJECTS_ = Object.freeze([
  "COPPHA", 
  "COTTHEP", 
  "XAY", 
  "SONBA",
  "TRAT"
  ]);

  // bac nghe
const EMPLOYEE_SKILL_LEVELS_ = Object.freeze([
  "Phụ trợ", 
  "Bậc 3", 
  "Bậc 2", 
  "Bậc 1"
  ]);
const EMPLOYEE_DIGITS_ = /^[0-9]+$/;

// WeakMap giữ dữ liệu riêng của từng đối tượng, chỉ các phương thức bên dưới đọc trực tiếp.
const employeeData_ = new WeakMap();

/** Đánh dấu lỗi nghiệp vụ có thông báo mà Controller có thể trả cho người dùng. */
class EmployeeError extends Error {
  /** Gắn mã lỗi và thông báo cho từng ô nhập vào ngoại lệ nghiệp vụ. */
  constructor(message, code, fields) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

/** Biểu diễn học viên bằng tám trường văn bản bất biến. */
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
    employeeData_.set(this, Object.freeze(fields));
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

  /** Trả khóa đào tạo dưới dạng chuỗi để giữ nguyên các số 0 ở đầu. */
  getTrainingCourse() {
    return employeeData_.get(this).trainingCourse;
  }

  /** Trả số lớp theo đúng chuỗi chữ số đã nhập. */
  getClassNumber() {
    return employeeData_.get(this).classNumber;
  }

  /** Trả bậc nghề hiện tại của học viên. */
  getSkillLevel() {
    return employeeData_.get(this).skillLevel;
  }

  /** Ghép mã lớp khi có đủ môn học, khóa đào tạo và lớp. */
  getClassCode() {
    const subject = this.getSubject();
    const trainingCourse = this.getTrainingCourse();
    const classNumber = this.getClassNumber();
    if (!subject || !trainingCourse || !classNumber) return "";
    return [EMPLOYEE_CLASS_PREFIX_, subject, trainingCourse, classNumber].join(".");
  }

  /** Trả sáu giá trị C:H. Repository bổ sung thời gian và STT ở A:B. */
  toRow() {
    return [
      this.getRegiment(),
      this.getEmployeeId(),
      this.getFullName(),
      this.getClassCode(),
      this.getSkillLevel(),
      this.getPhoneNumber(),
    ];
  }

  /**
   * Tạo bản sao tám trường để kiểm tra hoặc gửi về giao diện.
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

// Kiểm tra chữ cái có dấu và không dấu
function employeeNameLetter_(character) {
  const letter = character.normalize("NFD")[0].toLowerCase();

  return (letter >= "a" && letter <= "z") || letter === "đ";
}

// Chuẩn hóa từng từ trong họ tên
function employeeNameWord_(word) {

  for (const character of word) {
    if (!employeeNameLetter_(character)) {
      return word;
    }
  }

  const lower = word.toLowerCase();

  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Chuẩn hóa tên từ mọi nguồn gửi, giữ nguyên dấu câu để Validator kiểm tra vị trí. */
function employeeFullName_(value) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFC").trim();
  if (text.length < 2) return text;
  const result = [];
  let word = "";
  for (const character of text) {
    const isSpace = character.trim() === "";
    if (!isSpace && !"'’.-".includes(character)) {
      word += character;
      continue;
    }
    if (word) {
      result.push(employeeNameWord_(word));
      word = "";
    }
    if (!isSpace) result.push(character);
    else if (result[result.length - 1] !== " ") result.push(" ");
  }
  if (word) result.push(employeeNameWord_(word));
  return result.join("");
}

/** Tạo khóa so sánh bằng chữ thường, giữ dấu tiếng Việt khi tìm kiếm và kiểm tra trùng. */
function employeeKey_(value) {
  return employeeText_(value).toLowerCase();
}
