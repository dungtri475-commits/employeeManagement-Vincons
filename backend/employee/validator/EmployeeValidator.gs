/** Kiểm tra định dạng từng trường và toàn bộ học viên trước khi ghi vào Data. */
class EmployeeValidator {
  /**
   * Kiểm tra cả tám trường ở bước lưu để chặn bản ghi không hợp lệ.
   * @param {Employee} employee Học viên đã được Service chuẩn hóa.
   * @throws {EmployeeError} Gộp thông báo của tất cả trường sai vào một lỗi nghiệp vụ.
   */
  validate(employee) {
    const result = this.inspect(employee.toJSON());
    if (!result.valid) {
      throw new EmployeeError(Object.values(result.errors).join(" "), "VALIDATION_ERROR", result.errors);
    }
  }

  /**
   * Chạy quy tắc của từng trường được chọn và gom lỗi theo tên trường để hiển thị trên form.
   * Lỗi ngoài phạm vi kiểm tra dữ liệu được chuyển tiếp cho Controller xử lý.
   * @param {Object} data Dữ liệu đã chuẩn hóa của học viên.
   * @param {string[]} [fields] Các trường cần kiểm tra, mặc định là cả tám trường.
   * @returns {Object} valid cho biết kết quả chung, errors chứa thông báo của từng trường sai.
   */
  inspect(data, fields = EMPLOYEE_FIELDS_) {
    const checks = {
      regiment: this.validateRegiment,
      employeeId: this.validateEmployeeId,
      fullName: this.validateFullName,
      subject: this.validateSubject,
      trainingCourse: this.validateDigits,
      classNumber: this.validateDigits,
      skillLevel: this.validateSkillLevel,
      phoneNumber: this.validatePhoneNumber,
    };
    const errors = {};
    for (const field of fields) {
      try {
        checks[field].call(this, data[field]);
      } catch (error) {
        if (!(error instanceof EmployeeError)) throw error;
        errors[field] = error.message;
      }
    }
    return { valid: Object.keys(errors).length === 0, errors };
  }

  /**
   * Kiểm tra mã dài ít nhất hai ký tự và bắt đầu bằng chữ hoặc số.
   * Ngoài chữ và số, phần còn lại cho phép dấu chấm, gạch dưới, gạch chéo và gạch ngang.
   */
  validateEmployeeId(id) {
    this.validateText_(id, "Mã nhân viên", 2);
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}._/-]*$/u.test(id)) {
      throw new EmployeeError("Mã nhân viên phải bắt đầu bằng chữ hoặc số và chỉ dùng thêm dấu chấm, gạch dưới, gạch ngang hoặc gạch chéo.");
    }
  }

  /**
   * Kiểm tra họ tên có ít nhất hai ký tự, hỗ trợ chữ có dấu và chỉ cho phép
   * khoảng trắng, nháy đơn, dấu chấm hoặc gạch nối giữa các phần tên.
   */
  validateFullName(name) {
    // kiem tra du lieu rong va do dai
    this.validateText_(name, "Họ và tên", 2);

    const fullName = name.normalize("NFC").trim();

    // Danh dau su ton tai cua khoang trang
    let hasSpace = false;

    // duyet qua tung ki tu
    for (const character of fullName) {

      // kiem tra khoang trang
      if (character.trim() === "") {
        hasSpace = true;
        continue;
      }

      // kiem tra chu cai
      if (!employeeNameLetter_(character)) {
        throw new EmployeeError("Họ và tên chỉ được chứa chữ cái và khoảng trắng.");
      }
    }

    // bat buoc phai co khoang trang phan cach
    if (!hasSpace) {
      throw new EmployeeError("Vui lòng nhập đầy đủ họ và tên, các từ phải cách nhau bằng khoảng trắng.");
    }
  }

  /** Kiểm tra số đã bỏ dấu phân cách, bắt đầu bằng 0 hoặc +84 và theo sau là 9 hoặc 10 chữ số. */
  validatePhoneNumber(phone) {
    if (!phone) throw new EmployeeError("Vui lòng nhập số điện thoại.");
    if (typeof phone !== "string" || !/^(?:0|\+84)[0-9]{9,10}$/.test(phone)) {
      throw new EmployeeError("Số điện thoại phải bắt đầu bằng 0 hoặc +84, sau đó là 9 hoặc 10 chữ số.");
    }
  }

  /** Chỉ chấp nhận môn học trong danh sách dùng để tạo mã lớp. */
  validateSubject(subject) {
    if (!EMPLOYEE_SUBJECTS_.includes(subject)) {
      throw new EmployeeError("Vui lòng chọn môn học hợp lệ.");
    }
  }

  /** Kiểm tra đúng số hiệu trung đoàn, kể cả số 0 ở đầu. */
  validateRegiment(regiment) {
    if (!EMPLOYEE_REGIMENTS_.includes(regiment)) {
      throw new EmployeeError("Trung đoàn chỉ được phép là 04 hoặc 08.");
    }
  }

  /** 
   * Khóa đào tạo và lớp 
   * phải là chuỗi không rỗng chỉ gồm chữ số từ 1 den 2 chu so. 
   */
  validateDigits(value) {

    const digitError = "Dữ liệu không hợp lệ. Vui lòng nhập đúng kí tự số";

    // Kiem tra kieu du lieu va chuoi rong
    if (typeof value !== "string" || value === "") {
      throw new EmployeeError(digitError);
    }

    // kiem tra tung ki tu
    for (const character of value) {
      if (character < "0" || character > "9") {
        throw new EmployeeError(digitError);
      }
    }

    // kiem tra do dai toi da
    if (value.length > 2) {
      throw new EmployeeError("Chỉ được nhập tối đa 2 chữ số.")
    }
  }

  /** Chỉ chấp nhận bậc nghề thuộc danh sách cho phép. */
  validateSkillLevel(skillLevel) {
    if (!EMPLOYEE_SKILL_LEVELS_.includes(skillLevel)) {
      throw new EmployeeError("Vui lòng chọn bậc nghề hợp lệ.");
    }
  }

  /**
   * Kiểm tra các điều kiện chung về độ dài, nội dung và ký tự được phép trước khi ghi vào ô.
   * @param {string} value Giá trị văn bản cần kiểm tra.
   * @param {string} label Nhãn tiếng Việt dùng trong thông báo lỗi.
   * @param {number} minLength Số ký tự Unicode tối thiểu sau khi chuẩn hóa.
   * @throws {EmployeeError} Khi giá trị trống, quá ngắn, thiếu chữ và số hoặc chứa ký tự bị cấm.
   */
  validateText_(value, label, minLength) {
    const text = employeeText_(value);
    if (!text) throw new EmployeeError("Vui lòng nhập " + label.toLowerCase() + ".");
    if (Array.from(text).length < minLength) {
      throw new EmployeeError(label + " cần tối thiểu " + minLength + " ký tự.");
    }
    // Chặn dấu bằng ở đầu vì setValues sẽ diễn giải nội dung ô thành công thức.
    if (text.startsWith("=") || /[\p{Cc}\p{Cf}]/u.test(text)) {
      throw new EmployeeError(label + " chứa ký tự không hợp lệ.");
    }
    if (!/[\p{L}\p{N}]/u.test(text)) {
      throw new EmployeeError(label + " cần có ít nhất một chữ cái hoặc chữ số.");
    }
  }
}
