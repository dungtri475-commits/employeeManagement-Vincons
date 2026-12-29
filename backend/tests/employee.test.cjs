const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { createRuntime, record, header, storedRow, assertSavedRow } = require("./runtime.cjs");
const { error } = require("node:console");

test("normalize eight fields, generate time, STT and class code, then write A:H once", () => {
  const { api, state } = createRuntime();
  const start = Date.now();
  const saved = api.saveEmployee({
    ...record, employeeId: undefined, employeeCode: " 00123 ",
    fullName: " Kiểm    Thử ".normalize("NFD"), phoneNumber: "090.000-0000",
    submittedAt: "2000-01-01", ordinal: 999, classCode: "custom", extra: true,
  });
  assert.deepEqual({ ...saved }, record);
  assertSavedRow(state.rows[1]);
  assert.ok(state.rows[1][0].getTime() >= start && state.rows[1][0].getTime() <= Date.now());
  assert.deepEqual(state.formats, [
    [2, 1, 1, 1, "dd/mm/yyyy hh:mm:ss"], [2, 2, 1, 1, "0"], [2, 3, 1, 6, "@"],
  ]);
  assert.deepEqual(state.events, ["try", "open", "write", "flush", "unlock"]);
});

test("direct saves normalize case and whitespace while preserving accents and repeated words", () => {
  const { api, state } = createRuntime();
  const cases = [
    ["  nGÔ   tRí\tdŨnG ".normalize("NFD"), "Ngô Trí Dũng"],
    ["NGÔ TRÍ DŨNG", "Ngô Trí Dũng"],
    ["ngô trí dũng", "Ngô Trí Dũng"],
    ["ĐẶNG  BẢO  BẢO", "Đặng Bảo Bảo"],
    ["nGô dŨng", "Ngô Dũng"],
    ["NgUyỄn vĂn An", "Nguyễn Văn An"],
    ["TrẦn ThỊ bẢo", "Trần Thị Bảo"],
  ];
  for (const [index, [fullName, expected]] of cases.entries()) {
    const data = { ...record, employeeId: "00" + index, fullName };
    assert.equal(api.validateEmployeeField("fullName", fullName).valid, true);
    assert.equal(api.validateEmployee(data).valid, true);
    assert.equal(api.saveEmployee(data).fullName, expected);
    assert.equal(state.rows[index + 1][4], expected);
  }
});

for (const [field, value] of [
  ["employeeId", "A"], ["employeeId", "bad id"], ["fullName", "Test 12"],
  ["fullName", "   "], ["fullName", " A "], ["fullName", "=ABC"], ["fullName", "Ngô\u200bTrí"],
  ["fullName", "NgôTríDũng"], ["fullName", "NGÔTRÍDŨNG"], ["fullName", "ngotridung"],
  ["fullName", "Dũng"], ["fullName", "  Dũng  "],
  ["fullName", "Ngô-Trí Dũng"], ["fullName", "Ngô.Trí Dũng"],
  ["fullName", "O'Neill An"], ["fullName", "ANH-THƯ O'NEILL"],
  ["phoneNumber", 123], ["phoneNumber", "001..1223"], ["phoneNumber", "123"],
  ["subject", "=1+2"], ["regiment", "\u200Bhidden"], ["subject", "  "],
  ["regiment", "4"], ["regiment", "05"], ["subject", "OTHER"], ["skillLevel", "Bậc 4"],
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

for (const field of ["trainingCourse", "classNumber"]) {
  test(field + " accepts only nonempty digit strings without trimming or conversion", () => {
    const { api, state } = createRuntime();
    for (const value of ["", " 01 ", "1A", "1.5", "-1", "1e3", "1 2", 12]) {
      const input = { ...record, [field]: value };
      const message = "Dữ liệu không hợp lệ. Vui lòng nhập đúng kí tự số";
      assert.equal(api.validateEmployeeField(field, value).errors[field], message);
      assert.equal(api.validateEmployee(input).errors[field], message);
      assert.throws(() => api.saveEmployee(input), err => err.fields[field] === message);
    }
    assert.deepEqual(state.events, []);
  });
}

test("round-trip all dropdown choices, long courses and leading zeros", () => {
  const { api, state } = createRuntime();
  state.caller = "owner@example.test";
  const courses = ["0", "07", "99", "10", "03"];
  const levels = ["Phụ trợ", "Bậc 3", "Bậc 2", "Bậc 1", "Bậc 3"];
  for (const [i, subject] of ["COPPHA", "COTTHEP", "XAY", "SONBA", "TRAT"].entries()) {
    const data = {
      ...record, employeeId: "000" + i, regiment: i % 2 ? "08" : "04",
      subject, trainingCourse: courses[i], classNumber: "0" + i, skillLevel: levels[i],
    };
    api.saveEmployee(data);
    const code = ["CG", subject, courses[i], "0" + i].join(".");
    assert.equal(state.rows[i + 1][5], code);
    assert.deepEqual({ ...api.getAllEmployees()[i] }, data);
    assert.equal(api.searchEmployees(code.toLowerCase()).length, 1);
    assert.equal(api.filterEmployees({ trainingCourse: courses[i], classNumber: data.classNumber }).length, 1);
  }
});

test("look up the exact employee code in D and preserve leading zeros in the eight-field record", () => {
  const other = storedRow.slice();
  other[3] = "123";
  other[5] = "CG.XAY.02.03";
  const { api, state } = createRuntime([header, other, storedRow]);
  const repository = vm.runInContext("new EmployeeRepository()", api);
  assert.equal(repository.existsByEmployeeId("0123"), false);
  assert.equal(repository.findByEmployeeId("0123"), null);
  assert.deepEqual({ ...repository.findByEmployeeId(" 00123 ").toJSON() }, record);
  assert.equal(repository.findByEmployeeId("123").getClassCode(), other[5]);
  assert.throws(() => api.saveEmployee(record), /DUPLICATE_EMPLOYEE_ID: Học viên đã tồn tại\./);
  assert.deepEqual(state.rows, [header, other, storedRow]);
  assert.ok(!state.events.includes("write"));
});

test("reject normalized duplicate after a successful request", () => {
  const { api, state } = createRuntime();
  api.saveEmployee(record);
  assert.throws(() => api.saveEmployee({ ...record, employeeId: " 00123 " }),
    /DUPLICATE_EMPLOYEE_ID: Học viên đã tồn tại\./);
  assert.equal(state.rows.length, 2);
  assert.equal(state.events.filter(event => event === "write").length, 1);
  assert.equal(state.events.at(-1), "unlock");
});

test("duplicate checks read only D below the header, even with a malformed F", () => {
  for (const value of [storedRow[5], "XÂY", "CG:COPPHA.03.01", ""]) {
    const existing = storedRow.slice();
    existing[5] = value;
    const { api, state } = createRuntime([header, existing]);
    assert.throws(() => api.saveEmployee({ ...record, subject: "XAY", classNumber: "09" }),
      /DUPLICATE_EMPLOYEE_ID: Học viên đã tồn tại\./);
    assert.deepEqual(state.reads, [[1, 1, 1, 8], [2, 4, 1, 1]]);
    assert.deepEqual(state.rows, [header, existing]);
    assert.deepEqual(state.events, ["try", "open", "unlock"]);
    api.saveEmployee({ ...record, employeeId: "00124" });
    assert.equal(state.rows.length, 3);
    assert.equal(state.rows[2][3], "00124");
  }
});

test("reject wrong tab ID before accessing its cells", () => {
  const { api, state } = createRuntime();
  state.tabId++;
  assert.throws(() => api.saveEmployee(record), /Data/);
  assert.deepEqual(state.reads, []);
  assert.deepEqual(state.events, ["try", "open", "unlock"]);
});

test("restrict lookup to the owner and reconstruct an eight-field record from C:H", () => {
  const { api, state } = createRuntime([header, storedRow]);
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
  assert.equal(api.filterEmployees({ regiment: "04", phoneNumber: "090.000.0000" }).length, 1);
  assert.equal(api.filterEmployees({ subject: "XAY" }).length, 0);
  assert.throws(() => api.filterEmployees({ extra: "" }));
});

test("preserve partial rows and formulas and reuse only trailing STT slots in B", () => {
  const partial = ["", "=ROW()-1", "", "", "Hàng đã có nội dung"];
  const formula = ["", "=ROW()-1", "", "", "", "", "", '=""'];
  const slot = ["", "=row()-1"];
  const { api, state } = createRuntime([header, partial, formula, slot, slot]);
  api.saveEmployee(record);
  assert.deepEqual(state.rows.slice(0, 3), [header, partial, formula]);
  assertSavedRow(state.rows[3]);
  assert.deepEqual(state.rows[4], slot);
  api.saveEmployee({ ...record, employeeId: "02" });
  assert.equal(state.rows[4][3], "02");
  assert.equal(state.rows.length, 5);
});

test("initialize an empty Data sheet with eight labels and expand for a second insert", () => {
  const { api, state } = createRuntime([]);
  state.capacity = 1;
  state.columns = 8;
  api.saveEmployee(record);
  api.saveEmployee({ ...record, employeeId: "02" });
  assert.deepEqual(state.rows[0], header);
  assertSavedRow(state.rows[1]);
  assert.equal(state.rows[2][3], "02");
  assert.equal(state.capacity, 3);
});

test("reject wrong, incomplete or reordered headers without changing the sheet", () => {
  for (const row of [["Ghi chú", ...header], header.slice(0, 7), header.toReversed(), Object.keys(record)]) {
    const { post, state } = createRuntime([row]);
    assert.equal(post("saveEmployee", record).error.code, "INVALID_SHEET_HEADER");
    assert.deepEqual(state.rows, [row]);
    assert.deepEqual(state.events, ["try", "open", "unlock"]);
  }
});

test("reject a grid narrower than A:H before accessing its cells", () => {
  const { post, state } = createRuntime([]);
  state.columns = 7;
  assert.equal(post("saveEmployee", record).error.code, "INVALID_SHEET_HEADER");
  assert.deepEqual(state.reads, []);
  assert.deepEqual(state.rows, []);
});


for (const field of ["trainingCourse", "classNumber"]) {

  test(field + "rejects more than two digits", () => {
    const { api, state } = createRuntime();

    for (const value of ["001", "123", "9999"]) {
      const input = { 
        ...record,
        [field]:value
      };

      const message = "Chỉ được nhập tối đa 2 chữ số.";

      assert.equal(
        api.validateEmployeeField(field, value).errors[field],
        message
      );

      assert.throws(
        () => api.saveEmployee(input),
        error => error.fields[field] === message
      );
    }

    assert.deepEqual(state.events, []);
  });
}