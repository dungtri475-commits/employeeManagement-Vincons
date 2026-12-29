/** Điều phối việc chuẩn hóa, kiểm tra, lưu và tra cứu dữ liệu học viên. */
class EmployeeService {
  /**
   * Thiết lập nơi lưu dữ liệu và bộ kiểm tra dùng cho các thao tác nghiệp vụ.
   * @param {EmployeeRepository} [repository] Thành phần đọc và ghi bản ghi.
   * @param {EmployeeValidator} [validator] Thành phần kiểm tra các trường của học viên.
   */
  constructor(repository = new EmployeeRepository(), validator = new EmployeeValidator()) {
    this.repository = repository;
    this.validator = validator;
  }

  /**
   * Đổi tên cũ employeeCode thành employeeId và chỉ kiểm tra trường được yêu cầu.
   * @param {string} field Tên ô nhập cần kiểm tra.
   * @param {string} value Nội dung hiện tại của ô nhập.
   * @returns {Object} Kết quả kiểm tra một trường, không truy cập Sheets.
   * @throws {EmployeeError} Khi tên trường nằm ngoài tám trường cho phép.
   */
  validateField(field, value) {
    const key = field === "employeeCode" ? "employeeId" : field;
    if (!EMPLOYEE_FIELDS_.includes(key)) {
      throw new EmployeeError("Trường dữ liệu không hợp lệ.", "BAD_REQUEST");
    }
    const data = this.normalize({ [key]: value });
    return this.validator.inspect(data, [key]);
  }

  /**
   * Tạo Employee từ dữ liệu đã chuẩn hóa để thu thập lỗi của toàn bộ biểu mẫu.
   * @param {Object} employeeData Dữ liệu cần kiểm tra trước khi người dùng lưu.
   * @returns {Object} Trạng thái hợp lệ và danh sách lỗi theo tên trường.
   */
  validateInput(employeeData) {
    const employee = new Employee(this.normalize(employeeData));
    return this.validator.inspect(employee.toJSON());
  }

  /**
   * Ghi nhận thời điểm nhận yêu cầu và kiểm tra học viên trước khi lấy khóa. Giữ khóa từ lúc kiểm tra
   * trùng mã đến khi ghi xong để hai yêu cầu đồng thời không cùng thêm một mã.
   * @param {Object} employeeData Dữ liệu nhận từ Controller.
   * @returns {Employee} Học viên vừa được lưu.
   * @throws {EmployeeError} Khi dữ liệu sai, hết thời gian chờ khóa hoặc mã đã tồn tại.
   */
  save(employeeData) {
    const submittedAt = new Date();
    const employee = new Employee(this.normalize(employeeData));
    this.validator.validate(employee);

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      throw new EmployeeError("Hệ thống đang bận. Vui lòng thử lại.", "BUSY");
    }
    try {
      if (this.checkDuplicate(employee)) {
        throw new EmployeeError("Học viên đã tồn tại.", "DUPLICATE_EMPLOYEE_ID");
      }
      this.repository.append(employee, submittedAt);
      return employee;
    } finally {
      lock.releaseLock();
    }
  }

  /**
   * Chọn đúng tám trường của Employee, chuẩn hóa văn bản và định dạng số điện thoại.
   * @param {Object} employeeData Dữ liệu gốc từ biểu mẫu.
   * @returns {Object} Bản dữ liệu mới để tạo Employee hoặc kiểm tra riêng từng trường.
   */
  normalize(employeeData) {
    if (!employeeData || typeof employeeData !== "object" || Array.isArray(employeeData)) {
      throw new EmployeeError("Dữ liệu học viên không hợp lệ.", "BAD_REQUEST");
    }
    // Chỉ dùng tên cũ employeeCode khi bên gửi chưa cung cấp employeeId.
    const id = employeeData.employeeId === undefined
      ? employeeData.employeeCode : employeeData.employeeId;
    const phone = employeeText_(employeeData.phoneNumber);
    // Kiểm tra nguyên văn các lựa chọn và chuỗi chữ số, kể cả khoảng trắng thừa.
    const raw = key => typeof employeeData[key] === "string" ? employeeData[key] : "";
    return {
      regiment: raw("regiment"),
      employeeId: employeeText_(id),
      fullName: employeeFullName_(employeeData.fullName),
      subject: raw("subject"),
      trainingCourse: raw("trainingCourse"),
      classNumber: raw("classNumber"),
      skillLevel: raw("skillLevel"),
      // Giữ nguyên số có dấu phân cách sai vị trí để Validator phát hiện lỗi.
      phoneNumber: /^\+?\d+(?:[ .-]\d+)*$/.test(phone) ? phone.replace(/[ .-]/g, "") : phone,
    };
  }

  /** Lấy các đối tượng Employee theo đúng thứ tự Repository đọc được. */
  getAll() {
    return this.repository.findAll();
  }

  /**
   * Tìm chuỗi con trong tám trường và mã lớp, bỏ qua khác biệt chữ hoa và chữ thường.
   * @param {string} keyword Từ khóa cần tìm sau khi chuẩn hóa khoảng trắng.
   * @returns {Employee[]} Các học viên phù hợp hoặc toàn bộ danh sách nếu từ khóa trống.
   */
  search(keyword) {
    if (typeof keyword !== "string") {
      throw new EmployeeError("Từ khóa tìm kiếm không hợp lệ.");
    }
    const key = employeeKey_(keyword);
    const employees = this.getAll();
    if (!key) return employees;
    return employees.filter(employee => {
      const values = [...Object.values(employee.toJSON()), employee.getClassCode()];
      return values.some(value => employeeKey_(value).includes(key));
    });
  }

  /**
   * Chuẩn hóa các tiêu chí một lần, bỏ qua giá trị trống rồi so khớp từng học viên.
   * @param {Object} criteria Tên trường và giá trị văn bản cần lọc.
   * @returns {Employee[]} Học viên khớp chính xác tất cả tiêu chí còn lại.
   * @throws {EmployeeError} Khi bộ lọc sai kiểu hoặc chứa tên trường không hợp lệ.
   */
  filter(criteria) {
    if (!criteria || typeof criteria !== "object" || Array.isArray(criteria)) {
      throw new EmployeeError("Bộ lọc không hợp lệ.");
    }
    const filters = [];
    for (const field of Object.keys(criteria)) {
      if (!EMPLOYEE_FIELDS_.includes(field) || typeof criteria[field] !== "string") {
        throw new EmployeeError("Trường lọc không hợp lệ.");
      }
      const value = employeeKey_(criteria[field]);
      if (!value) continue;
      const key = field === "phoneNumber" ? value.replace(/[\s.-]/g, "") : value;
      filters.push([field, key]);
    }

    if (!filters.length) return this.getAll();
    return this.getAll().filter(employee => {
      const data = employee.toJSON();
      return filters.every(([field, key]) => employeeKey_(data[field]) === key);
    });
  }

  /**
   * Tra cứu mã nhân viên trước khi thêm bản ghi. Hàm save giữ khóa trong lúc tra cứu.
   * @param {Employee} employee Học viên đã qua kiểm tra dữ liệu.
   * @returns {boolean} true nếu Data đã có mã này.
   */
  checkDuplicate(employee) {
    return this.repository.existsByEmployeeId(employee.getEmployeeId());
  }
}
