/**
 * Tiếp nhận yêu cầu GET khi người dùng mở Web App.
 * @returns {GoogleAppsScript.HTML.HtmlOutput} Trang nhập thông tin học viên.
 */
function doGet() {
  return getFrontend_();
}

/**
 * Nhận JSON từ giao diện web và trả trạng thái nghiệp vụ trong phản hồi JSON.
 * @param {Object} e Sự kiện POST do Google Apps Script cung cấp.
 * @returns {GoogleAppsScript.Content.TextOutput} Kết quả xử lý hoặc mã lỗi công khai.
 */
function doPost(e) {
  const response = handleEmployeePost_(e && e.postData);
  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Thêm menu nhập liệu khi người có quyền chỉnh sửa mở bảng tính liên kết. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Học viên")
    .addItem("Nhập thông tin", "showEmployeeForm")
    .addToUi();
}

/** Mở biểu mẫu của Web App trong hộp thoại Sheets khi người dùng chọn mục nhập thông tin. */
function showEmployeeForm() {
  const form = getFrontend_().setWidth(480).setHeight(640);
  SpreadsheetApp.getUi().showModalDialog(form, "Nhập thông tin học viên");
}
