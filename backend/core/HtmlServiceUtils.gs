/**
 * Nạp trang front-end/index đã đóng gói cho Web App và hộp thoại Google Sheets.
 * Đặt tiêu đề và điều chỉnh vùng hiển thị theo chiều rộng thiết bị.
 * @returns {GoogleAppsScript.HTML.HtmlOutput} Giao diện đã cấu hình cho HTML Service.
 */
function getFrontend_() {
  return HtmlService.createHtmlOutputFromFile("front-end/index")
    .setTitle("Quản lý học viên - Nhập thông tin")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
