const test = require("node:test");
const assert = require("node:assert/strict");
const { createRuntime, record, header } = require("./runtime.cjs");

test("normalize input, write five text fields once, then release the lock", () => {
  const { api, state } = createRuntime();
  const saved = api.saveEmployee({
    ...record, employeeId: undefined, employeeCode: " Test-01 ", extra: true,
    fullName: " Kiểm    Thử ".normalize("NFD"), phoneNumber: "000.000-0000",
  });
  assert.deepEqual({ ...saved }, record);
  assert.deepEqual(state.rows[1], Object.values(record));
  assert.deepEqual(state.formats, [[2, 1, 1, 5, "@"]]);
  assert.deepEqual(state.events, ["try", "open", "write", "flush", "unlock"]);
});

for (const [field, value] of [
  ["employeeId", "A"], ["employeeId", "bad id"], ["fullName", "Test 12"],
  ["phoneNumber", 123], ["phoneNumber", "001..1223"], ["phoneNumber", "123"],
  ["subject", "=1+2"], ["regiment", "\u200Bhidden"], ["subject", "  "],
]) {
  test("reject " + field + " before opening Sheets (" + JSON.stringify(value) + ")", () => {
    const { api, state } = createRuntime();
    const data = { ...record, [field]: value };
    assert.equal(api.validateEmployeeField(field, value).valid, false);
    assert.ok(api.validateEmployee(data).errors[field]);
    assert.throws(() => api.saveEmployee(data), err => err.code === "VALIDATION_ERROR");
    assert.deepEqual(state.events, []);
  });
}

test("reject normalized duplicate, including after a successful request", () => {
  const { api, state } = createRuntime();
  api.saveEmployee(record);
  assert.throws(() => api.saveEmployee({ ...record, employeeId: "  test-01  " }), /DUPLICATE_EMPLOYEE_ID/);
  assert.equal(state.rows.length, 2);
  assert.equal(state.events.at(-1), "unlock");
});

test("accept machine keys and the alternate name header, expand a full sheet", () => {
  for (const row of [Object.keys(record), header.map((v, i) => i === 1 ? "Họ và tên" : v)]) {
    const { api, state } = createRuntime([row]);
    state.capacity = 1;
    api.saveEmployee(record);
    assert.equal(state.capacity, 2);
    assert.deepEqual(state.rows[1], Object.values(record));
  }
});

test("reject wrong tab ID before accessing its cells", () => {
  const { api, state } = createRuntime();
  state.tabId++;
  assert.throws(() => api.saveEmployee(record), /Data/);
  assert.deepEqual(state.reads, []);
  assert.deepEqual(state.events, ["try", "open", "unlock"]);
});

test("no public employee lookup and no spreadsheet access for anonymous callers", () => {
  const { api, state } = createRuntime([header, Object.values(record)]);
  for (const caller of ["", "visitor@example.test"]) {
    state.caller = caller;
    assert.throws(() => api.getAllEmployees());
    assert.throws(() => api.searchEmployees(""));
    assert.throws(() => api.filterEmployees({}));
  }
  assert.deepEqual(state.events, []);
  state.caller = "owner@example.test";
  assert.deepEqual({ ...api.getAllEmployees()[0] }, record);
  assert.equal(api.searchEmployees("KIỂM").length, 1);
  assert.equal(api.filterEmployees({ regiment: "nhóm mẫu", phoneNumber: "000.000.0000" }).length, 1);
  assert.equal(api.filterEmployees({ subject: "mismatch" }).length, 0);
  assert.throws(() => api.filterEmployees({ extra: "" }));
});
