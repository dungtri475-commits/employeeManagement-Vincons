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

const numberedHeader = ["", ...header];

for (const title of ["", "STT", "Số thứ tự"]) {
  test("read and append B:F with A1 " + JSON.stringify(title), () => {
    const { api, state, post } = createRuntime([[title, ...header]]);
    const saved = api.saveEmployee({ ...record, employeeId: "0009" });
    assert.deepEqual(Object.keys(saved), Object.keys(record));
    assert.deepEqual(state.rows[0], [title, ...header]);
    assert.deepEqual(state.rows[1], ["=ROW()-1", ...Object.values(saved)]);
    assert.ok(state.formats.some(([, col, , width, fmt]) => col === 2 && width === 5 && fmt === "@"));
    assert.equal(post("saveEmployee", saved).error.code, "DUPLICATE_EMPLOYEE_ID");
    assert.equal(post("saveEmployee", record).success, true);
    assert.equal(state.rows.length, 3);
    state.caller = "owner@example.test";
    assert.deepEqual({ ...api.getAllEmployees()[0] }, { ...saved });
    assert.equal(api.searchEmployees("0009").length, 1);
    assert.equal(api.filterEmployees({ regiment: record.regiment }).length, 2);
  });
}

test("reuse prefilled numbering, preserve partial rows and formulas, and ignore STT during deduplication", () => {
  const { api, state } = createRuntime([
    numberedHeader, ["=row()-1", "", "Hàng đã có nội dung"], ["=row()-1"], ["=row()-1"],
  ]);
  api.saveEmployee({ ...record, employeeId: "02" });
  assert.deepEqual(state.rows[1], ["=row()-1", "", "Hàng đã có nội dung"]);
  assert.equal(state.rows[2][0], "=row()-1");
  assert.equal(state.rows[2][1], "02");
  assert.deepEqual(state.rows[3], ["=row()-1"]);
  api.saveEmployee(record);
  assert.deepEqual(state.rows[3], ["=row()-1", ...Object.values(record)]);
  assert.equal(state.rows.length, 4);
});

test("a new empty Data sheet gets STT and five labels including a working second insert", () => {
  const { api, state } = createRuntime([]);
  state.capacity = 1;
  api.saveEmployee(record);
  api.saveEmployee({ ...record, employeeId: "02" });
  assert.deepEqual(state.rows[0], ["STT", ...header]);
  assert.deepEqual(state.rows[1], ["=ROW()-1", ...Object.values(record)]);
  assert.equal(state.rows[2][1], "02");
  assert.equal(state.capacity, 3);
});

test("reject unknown, partial and reordered headers without changing the sheet", () => {
  for (const row of [["Ghi chú", ...header], ["", ...header.slice(0, 4)], ["", ...header.toReversed()]]) {
    const { post, state } = createRuntime([row]);
    assert.equal(post("saveEmployee", record).error.code, "INVALID_SHEET_HEADER");
    assert.deepEqual(state.rows, [row]);
    assert.deepEqual(state.events, ["try", "open", "unlock"]);
  }
});

test("a five-column legacy grid does not need a sixth column", () => {
  const { api, state } = createRuntime();
  state.columns = 5;
  api.saveEmployee(record);
  assert.deepEqual(state.rows[1], Object.values(record));
});
