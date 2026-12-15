(function (window, document) {
  "use strict";

  window.EmployeeApp = window.EmployeeApp || {};
  window.EmployeeApp.Pages = window.EmployeeApp.Pages || {};

  const FIELD_LABELS = {
    employeeCode: "mã nhân viên",
    fullName: "họ và tên",
    phoneNumber: "số điện thoại",
    subject: "môn học",
    regiment: "trung đoàn",
  };

  function serverField(name) {
    return name === "employeeCode" ? "employeeId" : name;
  }

  function normalizeText(value) {
    return value.normalize("NFC").trim().replace(/\s+/g, " ");
  }

  function getFieldError(name, raw) {
    const value = normalizeText(raw);
    if (!value) return "Vui lòng nhập " + FIELD_LABELS[name] + ".";
    if (name === "phoneNumber") {
      const valid = /^\+?\d+(?:[ .-]\d+)*$/.test(value) &&
        /^(?:0|\+84)\d{9,10}$/.test(value.replace(/[ .-]/g, ""));
      return valid ? "" : "Số điện thoại không hợp lệ. Ví dụ 0912345678.";
    }
    if (value.startsWith("=") || /[\p{Cc}\p{Cf}]/u.test(value)) {
      return "Trường này chứa ký tự không hợp lệ.";
    }
    if (name === "employeeCode") {
      if (Array.from(value).length < 2) return "Mã nhân viên cần tối thiểu 2 ký tự.";
      return /^[\p{L}\p{N}][\p{L}\p{M}\p{N}._/-]*$/u.test(value)
        ? "" : "Mã phải bắt đầu bằng chữ hoặc số. Chỉ dùng thêm các dấu . _ - /";
    }
    if (name === "fullName") {
      if (Array.from(value).length < 2) return "Họ và tên cần tối thiểu 2 ký tự.";
      return /^\p{L}[\p{L}\p{M}]*(?:[ '’.-]\p{L}[\p{L}\p{M}]*)*$/u.test(value)
        ? "" : "Họ và tên chỉ gồm chữ, khoảng trắng, dấu chấm, gạch nối hoặc dấu nháy đơn.";
    }
    return /[\p{L}\p{N}]/u.test(value) ? "" : "Vui lòng nhập ít nhất một chữ cái hoặc chữ số.";
  }

  const FALLBACK_TEMPLATE = `
<section class="input-employee-card" aria-labelledby="page-banner-title">
  <header class="input-employee-banner">
    <h1 id="page-banner-title" class="input-employee-banner__title">
      QUẢN LÝ HỌC VIÊN
    </h1>
  </header>

  <h2 class="input-employee-heading">Nhập thông tin</h2>

  <form id="input-employee-form" class="input-employee-form" novalidate>
    <div class="form-group" data-field="employeeCode">
      <label class="form-label" for="employeeCode">Mã nhân viên</label>
      <input
        id="employeeCode"
        name="employeeCode"
        type="text"
        class="form-control"
        placeholder="Nhập thông tin"
        autocomplete="off"
        required
      />
      <p class="form-error" id="employeeCode-error" role="alert"></p>
    </div>

    <div class="form-group" data-field="fullName">
      <label class="form-label" for="fullName">Họ và tên</label>
      <input
        id="fullName"
        name="fullName"
        type="text"
        class="form-control"
        placeholder="Nhập thông tin"
        autocomplete="name"
        required
      />
      <p class="form-error" id="fullName-error" role="alert"></p>
    </div>

    <div class="form-group" data-field="phoneNumber">
      <label class="form-label" for="phoneNumber">Số điện thoại</label>
      <input
        id="phoneNumber"
        name="phoneNumber"
        type="tel"
        inputmode="tel"
        class="form-control"
        placeholder="Nhập thông tin"
        autocomplete="tel"
        required
      />
      <p class="form-error" id="phoneNumber-error" role="alert"></p>
    </div>

    <div class="form-group" data-field="subject">
      <label class="form-label" for="subject">Môn học</label>
      <input
        id="subject"
        name="subject"
        type="text"
        class="form-control"
        placeholder="Nhập thông tin"
        autocomplete="off"
        required
      />
      <p class="form-error" id="subject-error" role="alert"></p>
    </div>

    <div class="form-group" data-field="regiment">
      <label class="form-label" for="regiment">Trung đoàn</label>
      <input
        id="regiment"
        name="regiment"
        type="text"
        class="form-control"
        placeholder="Nhập thông tin"
        autocomplete="off"
        required
      />
      <p class="form-error" id="regiment-error" role="alert"></p>
    </div>

    <div class="form-actions">
      <button type="button" id="btn-reset" class="btn btn-secondary">
        Làm mới
      </button>
      <button type="submit" id="btn-submit" class="btn btn-primary">
        <span class="btn__spinner" aria-hidden="true"></span>
        <span class="btn__label">Lưu dữ liệu</span>
      </button>
    </div>
  </form>
</section>
`.trim();

  function showToast(message, type) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const variant = type || "info";
    const toast = document.createElement("div");
    toast.className = "toast toast--" + variant;
    toast.setAttribute("role", "status");

    const iconSvg =
      variant === "success"
        ? '<svg class="toast__icon" viewBox="0 0 20 20" fill="none"><path d="M16.25 5.625L8.125 13.75L4.375 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : variant === "error"
        ? '<svg class="toast__icon" viewBox="0 0 20 20" fill="none"><path d="M10 6.25V10.625M10 13.75H10.008M17.5 10C17.5 14.1421 14.1421 17.5 10 17.5C5.85786 17.5 2.5 14.1421 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5C14.1421 2.5 17.5 5.85786 17.5 10Z" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg class="toast__icon" viewBox="0 0 20 20" fill="none"><path d="M10 9.375V13.75M10 6.25H10.008M17.5 10C17.5 14.1421 14.1421 17.5 10 17.5C5.85786 17.5 2.5 14.1421 2.5 10C2.5 5.85786 5.85786 2.5 10 2.5C14.1421 2.5 17.5 5.85786 17.5 10Z" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    toast.innerHTML = iconSvg + "<span></span>";
    toast.querySelector("span").textContent = message;
    container.appendChild(toast);

    window.requestAnimationFrame(function () {
      toast.classList.add("is-visible");
    });

    window.setTimeout(function () {
      toast.classList.remove("is-visible");
      window.setTimeout(function () {
        toast.remove();
      }, 240);
    }, 3200);
  }

  const InputEmployeePage = {
    cleanupFns: [],

    getFallbackTemplate: function () {
      return FALLBACK_TEMPLATE;
    },

    init: function (root) {
      this.destroy();

      const form = root.querySelector("#input-employee-form");
      if (!form) return;

      const fields = {
        employeeCode: root.querySelector("#employeeCode"),
        fullName: root.querySelector("#fullName"),
        phoneNumber: root.querySelector("#phoneNumber"),
        subject: root.querySelector("#subject"),
        regiment: root.querySelector("#regiment"),
      };
      const resetBtn = root.querySelector("#btn-reset");
      const submitBtn = root.querySelector("#btn-submit");
      const submitLabel = submitBtn ? submitBtn.querySelector(".btn__label") : null;

      let isSubmitting = false;

      const addListener = (target, event, handler) => {
        if (!target) return;
        target.addEventListener(event, handler);
        this.cleanupFns.push(function () {
          target.removeEventListener(event, handler);
        });
      };

      const setFieldError = (fieldName, message) => {
        const group = form.querySelector('.form-group[data-field="' + fieldName + '"]');
        const errorEl = form.querySelector("#" + fieldName + "-error");
        const inputEl = fields[fieldName];
        if (!group || !errorEl) return;

        if (message) {
          group.classList.add("has-error");
          errorEl.textContent = message;
          if (inputEl) inputEl.setAttribute("aria-invalid", "true");
        } else {
          group.classList.remove("has-error");
          errorEl.textContent = "";
          if (inputEl) inputEl.removeAttribute("aria-invalid");
        }
      };

      const clearAllErrors = () => {
        Object.keys(fields).forEach(function (name) {
          setFieldError(name, "");
        });
      };

      const validateField = (name) => {
        const message = getFieldError(name, fields[name].value);
        setFieldError(name, message);
        return !message;
      };

      const validateAll = () => {
        let firstInvalidField = null;
        Object.keys(fields).forEach(function (fieldName) {
          const valid = validateField(fieldName);
          if (!valid && !firstInvalidField) {
            firstInvalidField = fields[fieldName];
          }
        });
        if (firstInvalidField) {
          firstInvalidField.focus();
          return false;
        }
        return true;
      };

      // Ánh xạ lỗi của cả bước kiểm tra và bước ghi về đúng ô trên biểu mẫu.
      const displayServerErrors = (errors) => {
        let first;
        for (const name of Object.keys(fields)) {
          const message = errors[serverField(name)];
          setFieldError(name, message || "");
          if (message && !first) first = fields[name];
        }
        return first;
      };

      const setLoading = (loading) => {
        isSubmitting = loading;
        Object.values(fields).forEach(input => { input.disabled = loading; });
        if (submitBtn) {
          submitBtn.disabled = loading;
          submitBtn.classList.toggle("is-loading", loading);
        }
        if (resetBtn) {
          resetBtn.disabled = loading;
        }
        if (submitLabel) {
          submitLabel.textContent = loading ? "Đang lưu..." : "Lưu dữ liệu";
        }
      };

      const resetForm = (shouldFocus) => {
        cancelChecks();
        verified.clear();
        form.reset();
        clearAllErrors();
        if (shouldFocus && fields.employeeCode) {
          fields.employeeCode.focus();
        }
      };

      const EmployeeService = window.EmployeeApp.EmployeeService;
      const pending = new Map();
      const verified = new Map();
      let disposed = false;

      const cancelCheck = (name) => {
        const check = pending.get(name);
        if (check) window.clearTimeout(check.timer);
        pending.delete(name);
      };

      const cancelChecks = () => pending.forEach((_, name) => cancelCheck(name));
      this.cleanupFns.push(() => {
        disposed = true;
        cancelChecks();
        verified.clear();
      });

      const checkField = async (name, check) => {
        check.timer = null;
        const current = () => pending.get(name) === check && fields[name].value === check.value;
        try {
          const key = serverField(name);
          const result = await EmployeeService.validateEmployeeField(key, check.value);
          if (!current()) return;
          setFieldError(name, result.errors[key] || "");
          if (result.valid) verified.set(name, check.value);
        } catch {
          if (current()) setFieldError(name, "Chưa kiểm tra được. Hệ thống sẽ thử lại khi lưu.");
        } finally {
          if (pending.get(name) === check) pending.delete(name);
        }
      };

      Object.keys(fields).forEach(name => {
        const input = fields[name];
        addListener(input, "input", event => {
          cancelCheck(name);
          verified.delete(name);
          if (event.isComposing || !validateField(name)) return;
          const check = { value: input.value };
          check.timer = window.setTimeout(() => checkField(name, check), 400);
          pending.set(name, check);
        });
        addListener(input, "blur", () => {
          const check = pending.get(name);
          if (check && check.timer !== null) {
            window.clearTimeout(check.timer);
            checkField(name, check);
          } else if (!input.value.trim()) {
            validateField(name);
          }
        });
      });

      // Reset action ("Làm mới")
      addListener(resetBtn, "click", function () {
        if (isSubmitting) return;
        resetForm(true);
      });

      // Submit action ("Lưu dữ liệu")
      addListener(form, "submit", async function (event) {
        event.preventDefault();
        if (isSubmitting) return;
        cancelChecks();
        if (!validateAll()) return;

        const payload = {};
        for (const name of Object.keys(fields)) {
          payload[serverField(name)] = normalizeText(fields[name].value);
        }
        payload.phoneNumber = payload.phoneNumber.replace(/[ .-]/g, "");

        let focusAfterSubmit;
        let saveStarted = false;
        setLoading(true);
        try {
          // A fast submit or autofill can skip individual checks. Validate those values together.
          const unchecked = Object.keys(fields).some(name => verified.get(name) !== fields[name].value);
          if (unchecked) {
            const result = await EmployeeService.validateEmployee(payload);
            if (disposed) return;
            if (!result.valid) {
              focusAfterSubmit = displayServerErrors(result.errors);
              return;
            }
          }
          saveStarted = true;
          await EmployeeService.saveEmployee(payload);
          if (disposed) return;
          showToast("Lưu dữ liệu học viên thành công!", "success");
          resetForm(false);
          focusAfterSubmit = fields.employeeCode;
        } catch (error) {
          if (disposed) return;
          // HTTP trả mã lỗi riêng. HTML Service chuyển mã lỗi qua thông báo.
          const hasCode = code => error?.code === code || String(error?.message).includes(code + ":");
          if (hasCode("DUPLICATE_EMPLOYEE_ID")) {
            setFieldError("employeeCode", "Mã nhân viên đã tồn tại.");
            focusAfterSubmit = fields.employeeCode;
          } else if (error?.code === "VALIDATION_ERROR" && error.fields) {
            focusAfterSubmit = displayServerErrors(error.fields);
          } else if (hasCode("INVALID_SHEET_HEADER")) {
            showToast("Chưa lưu. Vui lòng kiểm tra tiêu đề các cột trong tab Data.", "error");
          } else if (hasCode("BUSY")) {
            showToast("Hệ thống đang bận. Vui lòng thử lại.", "error");
          } else if (saveStarted) {
            showToast("Chưa xác nhận được kết quả lưu. Vui lòng kiểm tra trước khi gửi lại.", "error");
          } else {
            showToast("Không thể kiểm tra dữ liệu. Vui lòng thử lại.", "error");
          }
        } finally {
          if (!disposed) {
            setLoading(false);
            if (focusAfterSubmit) focusAfterSubmit.focus();
          }
        }
      });
    },

    destroy: function () {
      while (this.cleanupFns.length) {
        const fn = this.cleanupFns.pop();
        try {
          fn();
        } catch (e) {
          // ignore cleanup errors
        }
      }
    },
  };

  window.EmployeeApp.Pages.inputEmployee = InputEmployeePage;
})(window, document);
