const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { createRuntime, record, header } = require("./runtime.cjs");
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
  const fields = Object.fromEntries(Object.entries(record)
    .map(([k, v]) => [k === "employeeId" ? "employeeCode" : k, element(v)]));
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
    await form.submit();
    assert.match(form.errors.employeeCode.textContent, /đã tồn tại/);
    assert.equal(form.resets(), 1);
    assert.equal(form.state.rows.length, 2);
  });

  test(mode + " keeps input after validation and storage errors", async () => {
    const form = formRuntime(mode);
    form.fields.phoneNumber.value = "12";
    await form.submit();
    assert.match(form.errors.phoneNumber.textContent, /không hợp lệ/);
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
    ok: true, json: async () => ({ success: true, data: { ...record, employeeId: "Other" } }),
  });
  await assert.rejects(window.EmployeeApp.EmployeeService.saveEmployee(record), /Chưa xác nhận/);
});

for (const mode of ["rpc", "http"]) {
  test(mode + " saves into B:F and shows a specific error on an unrecognized header", async () => {
    const numbered = formRuntime(mode, [["", ...header]]);
    await numbered.submit();
    assert.equal(numbered.resets(), 1);
    assert.deepEqual(numbered.state.rows[1], ["=ROW()-1", ...Object.values(record)]);
    const malformed = formRuntime(mode, [["", "wrong"]]);
    await malformed.submit();
    assert.equal(malformed.resets(), 0);
    assert.match(malformed.toasts[0], /tiêu đề.*Data/i);
    assert.equal(malformed.state.rows.length, 1);
  });
}
