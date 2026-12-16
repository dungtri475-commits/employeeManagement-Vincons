const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { createRuntime, config } = require("./runtime.cjs");
const { webFiles, backendFiles, buildFrontend, resolveWebAppUrl } = require("../tools/build.cjs");

test("static web package excludes local configuration and server code", () => {
  const url = "https://script.google.com/macros/s/offline-test/exec";
  const files = webFiles(url);
  assert.ok(files["services/employeeService.js"].includes(url));
  assert.ok(Object.keys(files).every(name => !/\.json$|\.gs$|\.local\./.test(name)));
  assert.throws(() => webFiles("https://example.test/exec"), /webAppUrl/);
  for (const [, file] of files["index.html"].matchAll(/(?:src|href)="\.\/([^"]+)"/g)) {
    assert.ok(files[file], file);
  }
});

test("build a complete HTML Service response with the exact page template and styles", () => {
  const html = createRuntime().api.doGet().html;
  const web = webFiles();
  assert.equal(html, buildFrontend(web));
  assert.doesNotMatch(html, /(?:src|href)="\.\/|offline-spreadsheet/);
  assert.ok(html.includes(web["styles/global.css"]));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 4);
  for (const [, code] of scripts) new vm.Script(code);
  for (const ext of ["html", "css"]) {
    const asset = html.match(new RegExp('data:text/' + ext + ';charset=utf-8;base64,([^"]+)'));
    assert.ok(asset);
    assert.equal(Buffer.from(asset[1], "base64").toString(), web["page/inputEmployee/inputEmployee." + ext]);
  }
  delete web["page/inputEmployee/inputEmployee.html"];
  assert.throws(() => buildFrontend(web), /Thiếu tài nguyên/);
});

test("package only the manifest, HTML and Apps Script layers", () => {
  const files = backendFiles(config);
  assert.equal(JSON.parse(files["appsscript.json"]).runtimeVersion, "V8");
  assert.ok(files["backend/core/DeploymentConfig.gs"].includes(config.parentId));
  for (const [name, contents] of Object.entries(files)) {
    assert.match(
      name,
      /^(?:appsscript\.json|front-end\/index\.html|backend\/(?:core|employee\/(?:controller|model|repository|service|validator))\/\w+\.gs)$/
    );
    if (name !== "backend/core/DeploymentConfig.gs") assert.ok(!contents.includes(config.parentId));
  }
});

test("Vercel uses the configured Apps Script URL in the static package only", () => {
  const url = "https://script.google.com/macros/s/test-production/exec";
  const value = resolveWebAppUrl({ VERCEL_ENV: "production", APPS_SCRIPT_URL: " " + url + "\n" });
  assert.equal(value, url);
  const service = webFiles(value)["services/employeeService.js"];
  assert.ok(service.includes('apiBaseUrl: "' + url + '"'));
  assert.ok(!backendFiles(config)["front-end/index.html"].includes(url));
});

test("reject missing or invalid production endpoints instead of publishing a disconnected form", () => {
  for (const value of [undefined, "", "  "]) {
    assert.throws(() => resolveWebAppUrl({ VERCEL_ENV: "production", APPS_SCRIPT_URL: value }),
      /APPS_SCRIPT_URL/);
  }
  for (const url of ["https://script.google.com/macros/s/test/dev", "https://example.test/exec"]) {
    assert.throws(() => webFiles(resolveWebAppUrl({ APPS_SCRIPT_URL: url })), /\/exec/);
  }
});

// Chạy lệnh build thật trong thư mục tạm, không chạm dist và cấu hình cá nhân của dự án.
function buildFixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, "vincons-build-"));
  t.after(() => {
    assert.equal(fs.realpathSync(root), root);
    assert.equal(path.dirname(root), parent);
    fs.rmSync(root, { recursive: true, force: true });
  });
  function write(name, content) {
    const dest = path.join(root, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
  }
  write("backend/tools/build.cjs", fs.readFileSync(require.resolve("../tools/build.cjs")));
  for (const [name, content] of Object.entries(webFiles())) write("front-end/" + name, content);
  const files = backendFiles(config);
  for (const [name, content] of Object.entries(files)) {
    if (name === "appsscript.json" || (name.endsWith(".gs") && !name.endsWith("/DeploymentConfig.gs"))) {
      write(name, content);
    }
  }
  const output = path.join(root, "dist/apps-script");
  const run = () => spawnSync(process.execPath, ["backend/tools/build.cjs", "backend"], {
    cwd: root, encoding: "utf8",
  });
  return { write, files, output, run };
}

test("replace old layer paths with the current employee package and rebuild twice", t => {
  const { write, files, output, run } = buildFixture(t);
  const relocated = Object.keys(files).filter(name => name.startsWith("backend/employee/"));
  assert.ok(relocated.length > 0);
  for (const name of relocated) {
    write("dist/apps-script/" + name.replace("backend/employee/", "backend/"), "old output");
  }

  for (let i = 0; i < 2; i++) {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    for (const name of relocated) {
      const oldFile = path.join(output, name.replace("backend/employee/", "backend/"));
      assert.equal(fs.existsSync(oldFile), false);
      assert.equal(fs.readFileSync(path.join(output, name), "utf8"), files[name]);
    }
  }
});

test("reject unrelated files before removing any previous output", t => {
  const { write, output, run } = buildFixture(t);
  const oldFile = "backend/controller/EmployeeController.gs";
  const unknown = "backend/controller/Other.gs";
  write("dist/apps-script/" + oldFile, "old output");
  write("dist/apps-script/" + unknown, "keep");
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Other\.gs/);
  assert.equal(fs.readFileSync(path.join(output, unknown), "utf8"), "keep");
  assert.equal(fs.readFileSync(path.join(output, oldFile), "utf8"), "old output");
});
