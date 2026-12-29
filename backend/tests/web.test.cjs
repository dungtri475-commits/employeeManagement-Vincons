const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { createRuntime, record, header, storedRow, assertSavedRow } = require("./runtime.cjs");
const { webFiles } = require("../tools/build.cjs");

const target = "https://script.google.com/macros/s/offline-test/exec";

// Cả hai đường gọi dùng chung mã trang, service phía trình duyệt và controller thật.
function formRuntime(mode, initial) {
  const { api, state } = createRuntime(initial);
  const files = webFiles(mode === "http" ? target : "");
  const toasts = [];
  const errors = {};
  let resets = 0;
  const window = {
    requestAnimationFrame() {}, setTimeout() {}, clearTimeout() {},
    async fetch(url, options) {
      if (url === "./api.local.json") return { ok: true, json: async () => ({ webAppUrl: target }) };
      assert.equal(url, target);
      assert.equal(options.method, "POST");
      assert.equal(options.credentials, "omit");
      const response = api.doPost({ postData: {
        type: options.headers["Content-Type"], contents: options.body,
        length: Buffer.byteLength(options.body),
      } });
      return { ok: true, json: async () => response };
    },
  };
  if (mode === "rpc") {
    window.google = { script: { run: {
      withSuccessHandler(done) {
        return { withFailureHandler(fail) {
          const runner = {};
          for (const name of ["validateEmployeeField", "validateEmployee", "saveEmployee"]) {
            runner[name] = (...args) => {
              try { done(api[name](...args)); }
              catch (e) { fail(new Error(e.message)); }
            };
          }
          return runner;
        } };
      },
    } } };
    window.fetch = async () => { throw new Error("Unexpected HTTP request"); };
  }

  const element = value => ({
    value, classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, removeAttribute() {}, focus() {},
    handlers: {},
    addEventListener(name, handler) { this.handlers[name] = handler; },
    removeEventListener(name) { delete this.handlers[name]; },
    fire(name, event = {}) { return this.handlers[name](event); },
  });
  // Lấy đúng loại phần tử và tên ô nhập từ mẫu HTML mà Router sử dụng.
  const template = files["page/inputEmployee/inputEmployee.html"];
  const fieldNames = { employeeCode: "employeeId", trainingClass: "classNumber" };
  const fields = {};
  for (const [, tag, id] of template.matchAll(/<(input|select)\b[^>]*\bid="([^"]+)"/g)) {
    const key = fieldNames[id] || id;
    assert.ok(Object.hasOwn(record, key), "Unexpected form field " + id);
    fields[id] = { ...element(record[key]), tagName: tag.toUpperCase() };
  }
  assert.equal(Object.keys(fields).length, 8);
  const form = {
    ...element(), reset() { resets++; },
    querySelector(selector) {
      if (selector.endsWith("-error")) return errors[selector.slice(1, -6)] ??= {};
      return element();
    },
  };
  const document = {
    createElement() { return { ...element(), span: {}, querySelector() { return this.span; } }; },
    getElementById: () => ({ appendChild: toast => toasts.push(toast.span.textContent) }),
  };
  const context = vm.createContext({ window, document });
  for (const name of ["services/employeeService.js", "page/inputEmployee/inputEmployee.js"]) {
    vm.runInContext(files[name], context, { filename: name });
  }
  window.EmployeeApp.Pages.inputEmployee.init({
    querySelector: id => id === "#input-employee-form" ? form : fields[id.slice(1)],
  });
  return {
    window, state, fields, errors, toasts, resets: () => resets,
    submit: () => form.fire("submit", { preventDefault() {} }),
  };
}

for (const mode of ["rpc", "http", "local"]) {
  test(mode + " formats the full name on blur without rewriting Vietnamese input as it is typed", async () => {
    const form = formRuntime(mode);
    const field = form.fields.fullName;
    const raw = "  nGÔ   tRí\u00a0dŨnG  ".normalize("NFD");
    field.value = raw;
    field.fire("input", { isComposing: true });
    assert.equal(field.value, raw);
    assert.equal(form.errors.fullName, undefined);
    field.fire("input");
    assert.equal(field.value, raw);
    assert.equal(form.errors.fullName.textContent, "");
    field.fire("blur");
    assert.equal(field.value, "Ngô Trí Dũng");
    assert.deepEqual(form.state.events, []);
    await form.submit();
    assert.equal(form.state.rows[1][4], "Ngô Trí Dũng");
  });

  test(mode + " submits a normalized name even without blur", async () => {
    const form = formRuntime(mode);
    form.fields.fullName.value = "   nGÔ   tRí\tDŨNG  ";
    const service = form.window.EmployeeApp.EmployeeService;
    const sent = [];
    for (const action of ["validateEmployee", "saveEmployee"]) {
      const original = service[action];
      service[action] = data => {
        sent.push(data.fullName);
        return original(data);
      };
    }
    await form.submit();
    assert.deepEqual(sent, ["Ngô Trí Dũng", "Ngô Trí Dũng"]);
    assert.equal(form.state.rows[1][4], "Ngô Trí Dũng");
  });

  test(mode + " validates, saves once on double click, and identifies duplicates", async () => {
    const form = formRuntime(mode);
    await Promise.all([form.submit(), form.submit()]);
    assert.equal(form.resets(), 1);
    assert.match(form.toasts[0], /thành công/);
    assert.equal(form.state.rows.length, 2);
    assertSavedRow(form.state.rows[1]);
    await form.submit();
    assert.equal(form.errors.employeeCode.textContent, "Học viên đã tồn tại.");
    assert.equal(form.resets(), 1);
    assert.equal(form.state.rows.length, 2);
  });

  test(mode + " shows the duplicate on the employee code even for an old subject in F", async () => {
    const previous = storedRow.slice();
    previous[5] = "XÂY";
    const form = formRuntime(mode, [header, previous]);
    await form.submit();
    assert.equal(form.errors.employeeCode.textContent, "Học viên đã tồn tại.");
    assert.equal(form.fields.employeeCode.value, record.employeeId);
    assert.equal(form.fields.phoneNumber.value, record.phoneNumber);
    assert.equal(form.resets(), 0);
    assert.deepEqual(form.toasts, []);
    assert.deepEqual(form.state.rows, [header, previous]);
    assert.deepEqual(form.state.events, ["try", "open", "unlock"]);
  });

  test(mode + " validates course, class and skill level before sending", async () => {
    const form = formRuntime(mode);
    form.fields.trainingCourse.value = "1A";
    form.fields.trainingClass.value = "-2";
    form.fields.skillLevel.value = "";
    await form.submit();
    const expected = "Dữ liệu không hợp lệ. Vui lòng nhập đúng kí tự số";
    assert.equal(form.errors.trainingCourse.textContent, expected);
    assert.equal(form.errors.trainingClass.textContent, expected);
    assert.match(form.errors.skillLevel.textContent, /chọn bậc nghề/);
    assert.equal(form.resets(), 0);
    assert.deepEqual(form.state.events, []);
  });

  test(mode + " reports an incorrect header without resetting the form", async () => {
    const form = formRuntime(mode, [header.toReversed()]);
    await form.submit();
    assert.equal(form.resets(), 0);
    assert.match(form.toasts[0], /tiêu đề.*Data/i);
    assert.equal(form.state.rows.length, 1);
  });

  test(mode + " keeps input after validation and storage errors", async () => {
    const form = formRuntime(mode);
    form.fields.phoneNumber.value = "12";
    await form.submit();
    assert.match(form.errors.phoneNumber.textContent, /đúng 10 chữ số/);
    assert.deepEqual(form.state.events, []);
    form.fields.phoneNumber.value = record.phoneNumber;
    form.state.writeError = true;
    await form.submit();
    assert.match(form.toasts.at(-1), /Chưa xác nhận/);
    assert.equal(form.resets(), 0);
    assert.equal(form.fields.employeeCode.disabled, false);
  });
}

test("the form and direct API agree on full name capitalization and spacing", () => {
  const { fields } = formRuntime("http");
  const { post } = createRuntime();
  const cases = [
    ["Ngô Trí Dũng", "Ngô Trí Dũng"],
    ["  ngô    trí    dũng  ", "Ngô Trí Dũng"],
    ["NGÔ ANH DŨNG", "Ngô Anh Dũng"],
    ["Lê Thị An", "Lê Thị An"],
    ["nGô dŨnG", "Ngô Dũng"],
    ["NgUyỄn vĂn An", "Nguyễn Văn An"],
    ["NguYễn HoÀng PhưƠng", "Nguyễn Hoàng Phương"],
    ["TrẦn ThỊ bẢo bẢO", "Trần Thị Bảo Bảo"],
    ["ĐặNg QuỐc Đạt", "Đặng Quốc Đạt"],
    ["ngo tri dung", "Ngo Tri Dung"],
  ];
  for (const [index, [fullName, expected]] of cases.entries()) {
    fields.fullName.value = fullName;
    fields.fullName.fire("blur");
    assert.equal(fields.fullName.value, expected);
    fields.fullName.fire("blur");
    assert.equal(fields.fullName.value, expected);
    const response = post("saveEmployee", { ...record, employeeId: "00" + index, fullName });
    assert.equal(response.success, true, fullName);
    assert.equal(response.data.fullName, expected);
  }
});

test("names without an internal space fail locally and on the API before any write", async () => {
  const form = formRuntime("http");
  const field = form.fields.fullName;
  const { post, state } = createRuntime();
  let checks = 0;
  form.window.setTimeout = () => { checks++; };
  for (const fullName of [
    "NgôTríDũng", "ngôTríDũng", "NGÔTRÍDŨNG", "ngotridung",
    "NgôAnhDũng", "LêThịAn", "nGô", "  Dũng  ",
  ]) {
    field.value = fullName;
    field.fire("input");
    field.fire("blur");
    await form.submit();
    assert.equal(field.value, fullName);
    assert.ok(form.errors.fullName.textContent.includes("khoảng trắng"), fullName);
    const response = post("saveEmployee", { ...record, fullName });
    assert.equal(response.success, false, fullName);
    assert.equal(response.error.code, "VALIDATION_ERROR");
    assert.equal(response.error.fields.fullName, form.errors.fullName.textContent);
  }
  assert.equal(checks, 0);
  assert.equal(form.resets(), 0);
  assert.deepEqual(form.state.events, []);
  assert.deepEqual(state.events, []);
});

test("full name rejects missing, too short and invalid values before contacting the server", async () => {
  const form = formRuntime("http");
  let requests = 0;
  form.window.fetch = async () => { requests++; throw Error("Unexpected request"); };
  for (const value of [
    "   ", " A ", "ß", "Ngô 12", "Ngô@Trí", "=ABC", "Trí\u200bDũng",
    "Ngô-Trí Dũng", "Ngô.Trí Dũng", "O'Neill An",
  ]) {
    form.fields.fullName.value = value;
    await form.submit();
    assert.ok(form.errors.fullName.textContent);
  }
  assert.equal(requests, 0);
  assert.equal(form.resets(), 0);
  assert.deepEqual(form.state.events, []);
});

test("a pending check for the original name cannot overwrite the normalized field", async () => {
  const form = formRuntime("http");
  const field = form.fields.fullName;
  let runCheck, resolveCheck;
  form.window.setTimeout = callback => { runCheck = callback; };
  let checkedName;
  form.window.EmployeeApp.EmployeeService.validateEmployeeField = (key, value) => {
    checkedName = value;
    return new Promise(resolve => { resolveCheck = resolve; });
  };
  field.value = "NGÔ TRÍ DŨNG";
  field.fire("input");
  const pending = runCheck();
  assert.equal(checkedName, "Ngô Trí Dũng");
  assert.equal(field.value, "NGÔ TRÍ DŨNG");
  field.fire("blur");
  resolveCheck({ valid: false, errors: { fullName: "stale" } });
  await pending;
  assert.equal(field.value, "Ngô Trí Dũng");
  assert.equal(form.errors.fullName.textContent, "");
});

test("a failed field check leaves blur working and the next submit retries validation", async () => {
  const form = formRuntime("http");
  const field = form.fields.fullName;
  let runCheck;
  form.window.setTimeout = callback => { runCheck = callback; };
  form.window.EmployeeApp.EmployeeService.validateEmployeeField = async () => { throw Error("Offline"); };
  field.value = "ngô trí dũng";
  field.fire("input");
  assert.equal(typeof runCheck, "function");
  await runCheck();
  assert.ok(form.errors.fullName.textContent.includes("Chưa kiểm tra được"));
  field.fire("blur");
  assert.equal(field.value, "Ngô Trí Dũng");
  await form.submit();
  assert.equal(form.state.rows[1][4], "Ngô Trí Dũng");
});

test("do not report success if the server confirms a different employee", async () => {
  const { window } = formRuntime("http");
  window.fetch = async () => ({
    ok: true, json: async () => ({ success: true, data: { ...record, employeeId: "99999" } }),
  });
  await assert.rejects(window.EmployeeApp.EmployeeService.saveEmployee(record), /Chưa xác nhận/);
});

test("do not report success when the server returns an incomplete record", async () => {
  const { window } = formRuntime("http");
  const incomplete = { ...record };
  delete incomplete.classNumber;
  window.fetch = async () => ({
    ok: true, json: async () => ({ success: true, data: incomplete }),
  });
  await assert.rejects(window.EmployeeApp.EmployeeService.saveEmployee(record), /Chưa xác nhận/);
});
