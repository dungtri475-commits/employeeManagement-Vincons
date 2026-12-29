(function (window, document) {
  "use strict";

  window.EmployeeApp = window.EmployeeApp || {};
  window.EmployeeApp.Pages = window.EmployeeApp.Pages || {};

  const FIELD_LABELS = {
    regiment: "trung đoàn",
    employeeCode: "mã nhân viên",
    fullName: "họ và tên",
    subject: "môn học",
    trainingCourse: "khoá đào tạo",
    trainingClass: "lớp",
    skillLevel: "bậc nghề",
    phoneNumber: "số điện thoại",
  };

  const FIELD_OPTIONS = {
    regiment: [
      "04", 
      "08",
    ],

    subject: [
      "COPPHA",
      "COTTHEP",
      "XAY",
      "SONBA",
      "TRAT"
    ],

    skillLevel: [
      "Phụ trợ",
      "Bậc 3",
      "Bậc 2",
      "Bậc 1",
    ],
  };

  const DIGIT_ERROR = "Dữ liệu không hợp lệ. Vui lòng nhập đúng kí tự số";

  function serverField(name) {
    const mapping = {
      employeeCode: "employeeId",
      trainingClass: "classNumber",
    };
    return mapping[name] || name;
  }

  // hàm chuẩn hoá chuõi
  function normalizeText(value) {
    return value.normalize("NFC").trim().replace(/\s+/g, " ");
  }

  // Xét riêng từng từ để xử lý cả trường hợp chỉ một phần họ tên viết liền.
  function splitJoinedName(word) {
    const parts = [];
    let start = 0;
    let hasVowel = false;
    let vowelGroups = 0;
    let previousWasVowel = false;
    for (let i = 0; i < word.length; i++) {
      const lower = word[i].toLowerCase();
      const isVowel = "aeiouy".includes(lower.normalize("NFD")[0]);
      if (i > 0 && word[i] !== lower) {
        if (i - start < 2 || !hasVowel) return [word];
        parts.push(word.slice(start, i));
        start = i;
        hasVowel = false;
      }
      if (isVowel && !previousWasVowel) vowelGroups++;
      if (isVowel) hasVowel = true;
      previousWasVowel = isVowel;
    }
    // Một cụm nguyên âm duy nhất có thể thuộc cùng một tiếng viết lẫn hoa thường.
    if (vowelGroups < 2 || !hasVowel || word.length - start < 2) return [word];
    parts.push(word.slice(start));
    return parts;
  }

 function normalizeFullName(value) {

  // Kiểm tra kiểu dữ liệu
  if (typeof value !== "string") {
    return "";
  }

  let text = "";

  for (const character of value.normalize("NFC").trim()) {
    if (character.trim() === "") {
      text += " ";
    } else {
      text += character;
    }
  }

  // tach chuoi theo khoang trang
  const words = text.split(" ");
  const result = [];
  // Duyệt từng phần tử trong mảng
  for (let i = 0; i < words.length; i++) {

    // Bỏ qua phần tử rỗng
    if (words[i] === "") {
      continue;
    }

    // Chuyển toàn bộ từ thành chữ thường
    const word = words[i].toLowerCase();

    // Lấy ký tự đầu tiên và viết hoa
    const firstLetter = word.charAt(0).toUpperCase();

    // Lấy các ký tự còn lại
    const remainingLetters = word.slice(1);

    // Ghép lại thành một từ hoàn chỉnh
    const normalizedWord = firstLetter + remainingLetters;

    // Thêm vào mảng kết quả
    result.push(normalizedWord);
  }

  // Ghép các từ bằng một dấu khoảng trắng
  return result.join(" ");
}

  // Kiểm tra chữ cái có dấu và không dấu
  function isAllowedLetter(character) {
    const letter = character.normalize("NFD")[0].toLowerCase();
    return (letter >= "a" && letter <= "z") || letter === "đ";
  }

  // Hàm kiểm tra các trường lỗi của dữ liệu đầu vào
  function getFieldError(name, raw) {

    const label = FIELD_LABELS[name] ?? name;
    const required = "Vui lòng nhập " + label + ".";

    // gắn kiểu đầu vào có thể là string có thể là number 
    const input = 
            typeof raw === "string" || 
            typeof raw === "number"
            ? String(raw)
            : "";       

    // kiểm tra khoá đào tạo (trainingCourse) và lớp (trainingClass) trước khi chuẩn hoá
    if (name === "trainingCourse" || name === "trainingClass") {

      // kiem tra du lieu rong
      if (input === "") {
        return required;
      }
      // kiem tra du lieu so nhap vao, kiem tra tung ki tu
      for (const character of input) {
        if (character < "0" || character > "9") {
        return DIGIT_ERROR;
        }  
      }

      // Gioi han toi da 2 chu so
      if (input.length > 2) {
        return "Chỉ được nhập tối đa 2 chữ số.";
      }
      
      return "";
    }

    // Kiểm tra giá trị thuộc danh sách cho phép, neu nhập giá trị không đúng trường dữ liệu không tương ứng -> báo lỗi cho người dùng
    if (Object.hasOwn(FIELD_OPTIONS, name)) {
      if (raw == null || raw === "") {
        return "Vui lòng chọn " + label + ".";
      }

      if (!FIELD_OPTIONS[name].includes(raw)) {
        return "Dữ liệu lựa chọn không hợp lệ. ";
      }
      return "";
    }

    // kiểm tra dữ liệu rỗng
    if (input === "") {
      return required;
    }

    /**
     * kiểm tra số điện thoại
     * 
     * số điện thoại phải bắt đầu từ số 0
     * không được chứa khaảng trắng
     * bắt buộc phải đủ 10 chữ số 
     * 
     */
    if (name === "phoneNumber") {
     
      // kiểm tra độ dài
      if (input.length !== 10) {
        return " Số điện thoại phải có đúng 10 chữ số. ";
      }

      // kiểm tra ký tự đầu tiên
      if (input[0] !== "0") {
        return "Số điện thoại phải bắt đầu bằng số 0. "
      }

      // kiểm tra 9 kí tự còn lại
      for (let i = 1; i < input.length; i++) {
        if (input[i] < "0" || input[i] > "9") {
          return "Số điện thoại chỉ được chứa chữ số, không được chứa khoảng trắng, chữ cái, hoặc các ký tự đặc biệt. ";
        }
      }
      // dữ liệu hợp lệ
      return "";
    }

    /** 
     * Kiểm tra mã học viên
     * 
     * chỉ cho phép ký tự chữ số
     * không giới hạn độ dài của id
     * tối thiểu phải là 2 ký tự chữ số
     * không cho phép các ký tự dặc biệt và ký tự chữ cái
    */
    if (name === "employeeCode") {
     
      // kiểm tra độ dài tối thiểu
      if (input.length < 2) {
        return "Mã nhân viên phải có ít nhất 2 ký tự trở lên. ";
      }

      // kiểm tra từng ký tự
      for (let i = 0; i < input.length; i++) {
        if (input[i] < "0" || input[i] > "9") {
          return "Mã nhân viên chỉ được chứa chữ số, không được chứa khoảng trắng, chữ cái, hoặc các ký tự đặc biệt. ";
        }
      }
      // dữ liệu hợp lệ
      return "";
    }

    // Kiểm tra khi nhập nhưng chỉ cập nhật nội dung ô lúc rời ô hoặc gửi biểu mẫu.
    if (name === "fullName") {
     
      // chuan hoa Unicode va xoa khoang trang hai dau
      const fullName = input.normalize("NFC").trim();

      // kiem tra du lieu rong
      if (fullName === "") {
        return required;
      }

      // kiem tra do dai ki tu
      if (fullName.length < 2) {
        return "Họ và tên cần tối thiểu 2 ký tự.";
      }

      // bien danh dau su ton tai cua khoang trang
      // ban dau gia dinh chua co khoang trang
      let hasSpace = false;

      // duyet tung ki tu
      for (const character of fullName) {

        // kiem tra khoang trang
        if (character.trim() === "") {
           hasSpace = true;
           continue;
        }
        
        // kiem tra chu cai
        if (!isAllowedLetter(character)) {
          return "Họ và tên chỉ được chứa chữ cái và khoảng trắng.";
        }
      }

      // bat buoc phai co khoang trang phan cach
      if (!hasSpace) {
        return "Vui lòng nhập đầy đủ họ và tên, các từ phải cách nhau bằng khoảng trắng.";
      }

      return "";
    }

  // chuan hoa cac truong du lieu còn lại
  const value = normalizeText(input);

  if (!value) {
    return required;
  }

  // Kiểm tra ký tự không hợp lệ
  if (value.startsWith("=") || /[\p{Cc}\p{Cf}]/u.test(input)) {
    return "Trường này chứa ký tự không hợp lệ.";
  }


  // kiểm tra mặc định các trường dữ liệu 
  for (const character of value) {

    // kiem tra chu so
    if ((character >= "0" && character <= "9") || isAllowedLetter(character)) {
      return ""
    }
  }
  return "Vui lòng nhập ít nhất một chữ cái hoặc một chữ số"
}

 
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

    init: function (root) {
      this.destroy();

      const form = root.querySelector("#input-employee-form");
      if (!form) return;

      // Đăng kí các trường dữ liệu theo danh sách FIELDS_LABELS
      const fields = Object.fromEntries(
        Object.keys(FIELD_LABELS).map(name => [
          name,
          root.querySelector("#" + name),
        ])
      );
        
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

      // Kết quả kiểm tra trước đó chỉ có giá trị với nội dung cũ.
      const applyFullName = () => {

        const input = fields.fullName;

       // kiem tra du lieu goc
        if (!validateField("fullName")) {
          return;
        }

        const formatted = normalizeFullName(input.value);

        if (formatted === input.value) {
          return;
        }
        cancelCheck("fullName");

        verified.delete("fullName");

        input.value = formatted;
      };

      const checkField = async (name, check) => {
        check.timer = null;
        const current = () => pending.get(name) === check && fields[name].value === check.value;
        try {
          const key = serverField(name);
          const value = name === "fullName" ? normalizeFullName(check.value) : check.value;
          const result = await EmployeeService.validateEmployeeField(key, value);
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

        // xác định sự kiện theo loại phần tử HTML
        const eventName = input.tagName === "SELECT" ? "change" : "input";

        addListener(input, eventName, event => {
          cancelCheck(name);
          verified.delete(name);
          if (event.isComposing || !validateField(name)) return;
          const check = { value: input.value };
          check.timer = window.setTimeout(() => checkField(name, check), 400);
          pending.set(name, check);
        });

        addListener(input, "blur", () => {
          if (name === "fullName") applyFullName();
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
        applyFullName();
        if (!validateAll()) return;

        // Khởi tạo dữ liệu gửi dến Backend
        const payload = {};

        for (const name of Object.keys(fields)) {
          const raw = fields[name].value;
          const preserveRaw =
            name === "fullName" ||
            name === "trainingCourse" ||
            name === "trainingClass" ||
            Object.hasOwn(FIELD_OPTIONS, name);
          payload[serverField(name)] = preserveRaw ? raw : normalizeText(raw);
        }

        // Chuẩn hoá số điện thoại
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
            setFieldError("employeeCode", "Học viên đã tồn tại.");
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
