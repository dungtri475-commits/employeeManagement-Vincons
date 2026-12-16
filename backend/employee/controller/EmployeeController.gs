/**
 * Chuyển giá trị của một ô nhập sang Service để kiểm tra trước khi lưu.
 * @param {string} field Tên trường của Employee hoặc tên cũ employeeCode.
 * @param {string} value Giá trị người dùng vừa nhập.
 * @returns {Object} Trạng thái valid và lỗi trong errors theo tên trường của Employee.
 */
function validateEmployeeField(field, value) {
  return employeeRequest_(service => service.validateField(field, value), true);
}

/**
 * Kiểm tra toàn bộ biểu mẫu trong một lần gọi để giao diện hiển thị các lỗi cùng lúc.
 * @param {Object} data Dữ liệu học viên từ biểu mẫu.
 * @returns {Object} Kết quả kiểm tra định dạng, chưa kiểm tra trùng mã trên Sheets.
 */
function validateEmployee(data) {
  return employeeRequest_(service => service.validateInput(data), true);
}

/**
 * Yêu cầu Service kiểm tra và lưu học viên rồi trả bản ghi đã chuẩn hóa cho giao diện.
 * @param {Object} data Dữ liệu học viên cần lưu.
 * @returns {Object} Tám trường của bản ghi vừa lưu.
 */
function saveEmployee(data) {
  return employeeRequest_(service => service.save(data), true);
}

/** Trả danh sách học viên cho tài khoản triển khai theo thứ tự các dòng trong Data. */
function getAllEmployees() {
  return employeeRequest_(service => service.getAll());
}

/**
 * Chuyển từ khóa đến Service để tìm trong tám trường của học viên và mã lớp.
 * @param {string} keyword Từ khóa trống sẽ lấy toàn bộ danh sách.
 * @returns {Object[]} Các bản ghi có ít nhất một trường chứa từ khóa.
 */
function searchEmployees(keyword) {
  return employeeRequest_(service => service.search(keyword));
}

/**
 * Lấy các học viên khớp đồng thời với những tiêu chí người dùng đã nhập.
 * @param {Object} criteria Các cặp tên trường và giá trị cần khớp chính xác.
 * @returns {Object[]} Danh sách bản ghi thỏa bộ lọc.
 */
function filterEmployees(criteria) {
  return employeeRequest_(service => service.filter(criteria));
}

/**
 * Mặc định chỉ cho tài khoản triển khai đọc dữ liệu. Các hàm nhập liệu công khai
 * chỉ trả lỗi kiểm tra hoặc chính bản ghi người dùng vừa gửi.
 * @param {Function} action Thao tác nhận một EmployeeService và trả kết quả nghiệp vụ.
 * @param {boolean} [publicForm=false] Chỉ Controller được bật cờ này cho kiểm tra và thêm mới.
 * @returns {Object|Object[]} Kết quả kiểm tra, một bản ghi hoặc danh sách bản ghi.
 */
function employeeRequest_(action, publicForm = false) {
  try {
    if (!publicForm) {
      const caller = Session.getActiveUser().getEmail();
      if (!caller || caller !== Session.getEffectiveUser().getEmail()) {
        throw new EmployeeError("Chỉ tài khoản triển khai mới được tra cứu dữ liệu học viên.");
      }
    }
    const result = action(new EmployeeService());
    if (Array.isArray(result)) return result.map(employee => employee.toJSON());
    return result instanceof Employee ? result.toJSON() : result;
  } catch (error) {
    if (error instanceof EmployeeError) {
      // HTML Service chỉ chuyển thông báo lỗi cho withFailureHandler.
      if (["DUPLICATE_EMPLOYEE_ID", "INVALID_SHEET_HEADER", "BUSY"].includes(error.code)) {
        throw new Error(error.code + ": " + error.message);
      }
      throw error;
    }
    throw new Error("Không thể truy cập dữ liệu học viên. Vui lòng kiểm tra cấu hình và quyền truy cập.");
  }
}
