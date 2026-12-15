/**
 * Giới hạn nội dung POST và phân tích JSON. Trình duyệt gửi text/plain để dùng
 * yêu cầu CORS đơn giản. Ứng dụng gọi trực tiếp cũng có thể gửi application/json.
 * @param {Object} body Nội dung e.postData của Apps Script.
 * @returns {Object} Yêu cầu có action và data.
 */
function parseEmployeePost_(body) {
  const type = String(body && body.type || "").split(";")[0].trim().toLowerCase();
  const limit = 64 * 1024;
  if (!["text/plain", "application/json"].includes(type) || typeof body.contents !== "string" ||
      body.length > limit || body.contents.length > limit) {
    throw new EmployeeError("Nội dung yêu cầu không hợp lệ.", "BAD_REQUEST");
  }
  let request;
  try {
    request = JSON.parse(body.contents);
  } catch {
    throw new EmployeeError("JSON không hợp lệ.", "BAD_REQUEST");
  }
  if (!request || typeof request.action !== "string" || !request.data ||
      typeof request.data !== "object" || Array.isArray(request.data)) {
    throw new EmployeeError("Yêu cầu cần có action và data hợp lệ.", "BAD_REQUEST");
  }
  return request;
}

/**
 * Chỉ cho phép kiểm tra và thêm học viên. Không tra cứu tên hàm từ chuỗi do client gửi.
 * @param {Object} body Nội dung POST, chưa được tin cậy.
 * @returns {Object} Kết quả có success và data hoặc error, không chứa lỗi nội bộ của Sheets.
 */
function handleEmployeePost_(body) {
  try {
    const { action, data } = parseEmployeePost_(body);
    const service = new EmployeeService();
    switch (action) {
      case "validateEmployeeField":
        return { success: true, data: service.validateField(data.field, data.value) };
      case "validateEmployee":
        return { success: true, data: service.validateInput(data) };
      case "saveEmployee":
        return { success: true, data: service.save(data).toJSON() };
      default:
        throw new EmployeeError("Thao tác không được hỗ trợ.", "BAD_REQUEST");
    }
  } catch (error) {
    if (error instanceof EmployeeError && error.code) {
      return { success: false, error: { code: error.code, message: error.message, fields: error.fields } };
    }
    return { success: false, error: { code: "SERVER_ERROR", message: "Không thể xử lý yêu cầu lúc này." } };
  }
}
