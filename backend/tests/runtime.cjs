const vm = require("node:vm");
const assert = require("node:assert/strict");
const { backendFiles } = require("../tools/build.cjs");

const header = ["Mã nhân viên", "Họ tên", "Số điện thoại", "Môn học", "Trung đoàn"];
const record = {
  employeeId: "Test-01", fullName: "Kiểm Thử", phoneNumber: "0000000000",
  subject: "Môn mẫu", regiment: "Nhóm mẫu",
};
const config = { parentId: "offline-spreadsheet", dataSheetId: 17 };
const bundle = backendFiles(config);
const server = new vm.Script(Object.entries(bundle)
  .filter(([name]) => name.endsWith(".gs"))
  .map(([, content]) => content).join("\n"));

// Chỉ chạy mã Apps Script trong bộ nhớ. Không cấp mạng hay tài khoản Google.
function createRuntime(initial = [header]) {
  const state = {
    rows: initial.map(row => Array.from(row)), caller: "", tabId: config.dataSheetId,
    capacity: 100, columns: 26, events: [], formats: [], reads: [], busy: false,
  };
  const sheet = {
    getSheetId: () => state.tabId,
    getMaxRows: () => state.capacity,
    getMaxColumns: () => state.columns,
    getLastRow: () => state.rows.length,
    insertRowsAfter(row, count) {
      assert.equal(row, state.capacity);
      state.capacity += count;
    },
    getRange(row, col, height = 1, width = 1) {
      assert.ok(row > 0 && col > 0 && height > 0 && width > 0);
      assert.ok(row + height - 1 <= state.capacity && col + width - 1 <= state.columns);
      function matrix(transform) {
        state.reads.push([row, col, height, width]);
        return Array.from({ length: height }, (_, i) =>
          Array.from({ length: width }, (_, j) =>
            transform(state.rows[row - 1 + i]?.[col - 1 + j] ?? "", row + i)));
      }
      return {
        getDisplayValues: () => matrix((v, r) => /^=row\(\)-1$/i.test(v) ? String(r - 1) : String(v)),
        getValues: () => matrix(v => v),
        getFormulas: () => matrix(v => String(v).startsWith("=") ? v : ""),
        isBlank: () => matrix(v => v === "").flat().every(Boolean),
        setNumberFormat(format) {
          state.formats.push([row, col, height, width, format]);
          return this;
        },
        setValues(values) {
          if (state.writeError) throw new Error("mock internal storage error");
          state.events.push("write");
          assert.equal(values.length, height);
          values.forEach((cells, i) => {
            assert.equal(cells.length, width);
            const dest = state.rows[row - 1 + i] ??= [];
            cells.forEach((value, j) => { dest[col - 1 + j] = value; });
          });
          return this;
        },
      };
    },
  };
  const api = vm.createContext({
    LockService: {
      getScriptLock: () => ({
        tryLock(ms) {
          assert.equal(ms, 10000);
          state.events.push("try");
          return !state.busy;
        },
        releaseLock: () => state.events.push("unlock"),
      }),
    },
    SpreadsheetApp: {
      openById(id) {
        state.events.push("open");
        assert.equal(id, config.parentId);
        return { getSheetByName: name => name === "Data" ? sheet : null };
      },
      flush: () => state.events.push("flush"),
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => state.caller }),
      getEffectiveUser: () => ({ getEmail: () => "owner@example.test" }),
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: body => ({
        setMimeType(type) {
          assert.equal(type, "application/json");
          return JSON.parse(body);
        },
      }),
    },
    HtmlService: {
      createHtmlOutputFromFile(name) {
        return {
          html: bundle[name + ".html"],
          setTitle() { return this; },
          addMetaTag() { return this; },
        };
      },
    },
  });
  server.runInContext(api);
  function post(action, data, type = "text/plain;charset=UTF-8") {
    const contents = JSON.stringify({ action, data });
    return api.doPost({ postData: { type, contents, length: Buffer.byteLength(contents) } });
  }
  return { api, state, post };
}

module.exports = { createRuntime, record, header, config };
