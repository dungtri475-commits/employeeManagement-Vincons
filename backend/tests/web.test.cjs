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
  let submit, resets = 0;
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
          for (const name of ["validateEmployee", "saveEmployee"]) {
            runner[name] = data => {
              try { done(api[name](data)); }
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
    addEventListener(name, handler) { if (name === "submit") submit = handler; },
    removeEventListener() {},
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
    submit: () => submit({ preventDefault() {} }),
  };
}

for (const mode of ["rpc", "http", "local"]) {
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
