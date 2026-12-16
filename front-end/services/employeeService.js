(function (window) {
  "use strict";

  window.EmployeeApp = window.EmployeeApp || {};

  // URL công khai của bản triển khai Web App. Chỉ server biết ID bảng tính.
  const CONFIG = {
    apiBaseUrl: "",
  };

  function hasAppsScriptRuntime() {
    return Boolean(window.google && window.google.script && window.google.script.run);
  }

  function toRecord(payload) {
    return {
      regiment: payload.regiment,

      employeeId:
        payload.employeeId === undefined
          ? payload.employeeCode
          : payload.employeeId,

      fullName: payload.fullName,
      subject: payload.subject,
      trainingCourse: payload.trainingCourse,
      classNumber: payload.classNumber,
      skillLevel: payload.skillLevel,
      phoneNumber: payload.phoneNumber,    
    };
  }

  /** Giữ cách gọi cũ cho hộp thoại trong Sheets và trang do HTML Service phục vụ. */
  function request(invoke) {
    return new Promise((resolve, reject) => {
      if (!hasAppsScriptRuntime()) {
        throw new Error("Chỉ hỗ trợ tra cứu trong Apps Script.");
      }
      invoke(window.google.script.run.withSuccessHandler(resolve).withFailureHandler(reject));
    });
  }

  /** Gửi JSON qua CORS, đọc phản hồi sau khi Google chuyển hướng đến Content Service. */
  async function post(action, data) {
    // Khi mở front-end qua máy chủ local, chỉ đọc URL công khai của Web App.
    if (!CONFIG.apiBaseUrl) {
      const config = await window.fetch("./api.local.json", { credentials: "omit", cache: "no-store" });
      if (!config.ok) throw new Error("Chưa cấu hình URL Web App.");
      CONFIG.apiBaseUrl = (await config.json()).webAppUrl;
    }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CONFIG.apiBaseUrl)) {
      throw new Error("Đường dẫn Web App không hợp lệ.");
    }
    const response = await window.fetch(CONFIG.apiBaseUrl, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      redirect: "follow",
      // text/plain cho phép gửi nội dung JSON mà không cần yêu cầu OPTIONS.
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ action, data }),
      signal: window.AbortSignal?.timeout?.(30000),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const result = await response.json();
    if (result?.success !== true) {
      const error = new Error("Yêu cầu chưa được xác nhận.");
      error.code = result?.error?.code;
      error.fields = result?.error?.fields;
      throw error;
    }
    return result.data;
  }

  /** Chỉ chấp nhận trạng thái kiểm tra có đủ kết quả và danh sách lỗi từng trường. */
  async function validate(action, data, invoke) {
    const result = hasAppsScriptRuntime() ? await request(invoke) : await post(action, data);
    if (typeof result?.valid !== "boolean" || !result.errors ||
        typeof result.errors !== "object" || Array.isArray(result.errors)) {
      throw new Error("Phản hồi kiểm tra không hợp lệ.");
    }
    return result;
  }

  function validateEmployeeField(field, value) {
    return validate("validateEmployeeField", { field, value },
      runner => runner.validateEmployeeField(field, value));
  }

  function validateEmployee(payload) {
    const record = toRecord(payload);
    return validate("validateEmployee", record, runner => runner.validateEmployee(record));
  }

  /** Chỉ xác nhận lưu khi server trả về đúng mã và đủ tám trường của bản ghi. */
  async function saveEmployee(payload) {
    const record = toRecord(payload);
    const embedded = hasAppsScriptRuntime();
    const saved = embedded
      ? await request(runner => runner.saveEmployee(record))
      : await post("saveEmployee", record);
    if (!saved || Object.keys(record).some(key => typeof saved[key] !== "string") ||
        saved.employeeId !== record.employeeId.normalize("NFC").trim()) {
      throw new Error("Chưa xác nhận được bản ghi đã lưu.");
    }
    return { success: true, data: saved, source: embedded ? "apps-script" : "api" };
  }

  window.EmployeeApp.EmployeeService = {
    CONFIG,
    hasAppsScriptRuntime,
    validateEmployeeField,
    validateEmployee,
    saveEmployee,
    getAllEmployees: () => request(runner => runner.getAllEmployees()),
    searchEmployees: keyword => request(runner => runner.searchEmployees(keyword)),
    filterEmployees: criteria => request(runner => runner.filterEmployees(criteria)),
  };
})(window);
