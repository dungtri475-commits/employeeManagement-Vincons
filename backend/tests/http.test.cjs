const test = require("node:test");
const assert = require("node:assert/strict");
const { createRuntime, record } = require("./runtime.cjs");

test("validate both a single field and the entire payload without accessing the spreadsheet", () => {
  const { post, state } = createRuntime();
  const single = post("validateEmployeeField", { field: "employeeCode", value: "01" });
  assert.deepEqual(single, { success: true, data: { valid: true, errors: {} } });
  assert.equal(post("validateEmployee", record, "application/json").data.valid, true);
  assert.equal(post("validateEmployeeField", { field: "other" }).error.code, "BAD_REQUEST");
  assert.deepEqual(state.events, []);
});

test("missing fields are reported individually, with no writes", () => {
  const { post, state } = createRuntime();
  const { error } = post("saveEmployee", {});
  assert.equal(error.code, "VALIDATION_ERROR");
  assert.deepEqual(Object.keys(error.fields), Object.keys(record));
  assert.deepEqual(state.events, []);
});

for (const action of ["getAllEmployees", "searchEmployees", "filterEmployees", "constructor", "__proto__"]) {
  test("no HTTP lookup via " + action, () => {
    const { post, state } = createRuntime();
    assert.equal(post(action, {}).error.code, "BAD_REQUEST");
    assert.deepEqual(state.events, []);
  });
}

test("reject incorrect content type, malformed JSON, missing or oversized input", () => {
  const { api, post, state } = createRuntime();
  assert.equal(post("saveEmployee", record, "text/html").error.code, "BAD_REQUEST");
  assert.equal(post("saveEmployee", null).error.code, "BAD_REQUEST");
  assert.equal(post("saveEmployee", { subject: "x".repeat(65536) }).error.code, "BAD_REQUEST");
  for (const postData of [undefined, { type: "text/plain", contents: "{" }]) {
    assert.equal(api.doPost({ postData }).error.code, "BAD_REQUEST");
  }
  assert.deepEqual(state.events, []);
});

test("lock contention never adds a second row", () => {
  const { post, state } = createRuntime();
  state.busy = true;
  assert.equal(post("saveEmployee", record).error.code, "BUSY");
  assert.deepEqual(state.events, ["try"]);
  state.busy = false;
  assert.deepEqual(post("saveEmployee", record), { success: true, data: record });
  assert.equal(post("saveEmployee", record).error.code, "DUPLICATE_EMPLOYEE_ID");
  assert.equal(state.rows.length, 2);
});

test("mask storage failures and still release the lock", () => {
  const { post, state } = createRuntime();
  state.writeError = true;
  const response = post("saveEmployee", record);
  assert.equal(response.error.code, "SERVER_ERROR");
  assert.doesNotMatch(JSON.stringify(response), /internal storage error/);
  assert.equal(state.events.at(-1), "unlock");
  assert.equal(state.rows.length, 1);
});
