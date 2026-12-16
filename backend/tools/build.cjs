const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const frontend = path.join(root, "front-end");
const apiFile = "front-end/api.local.json";
const appDir = "dist/apps-script";
const scriptFolders = [
  "core",
  "employee/controller",   
  "employee/model", 
  "employee/repository", 
  "employee/service", 
  "employee/validator"
  ];
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

// Cho phép build và kiểm thử trên máy chưa được cấp quyền triển khai.
function localSettings(file) {
  return fs.existsSync(path.join(root, file)) ? JSON.parse(read(file)) : {};
}

// Web tĩnh nhận URL công khai khi build. Bản Production cần cấu hình riêng trên Vercel.
function resolveWebAppUrl(env = process.env) {
  const url = env.APPS_SCRIPT_URL?.trim();
  if (url) return url;
  if (env.VERCEL_ENV === "production") {
    throw new Error("Thiếu APPS_SCRIPT_URL trên Vercel Production. Cần URL Web App kết thúc bằng /exec.");
  }
  return localSettings(apiFile).webAppUrl;
}

function deploymentConfig(requireTarget = false) {
  const clasp = localSettings(".clasp.json");
  const { dataSheetId = null } = localSettings("deployment.local.json");
  const idPattern = /^[A-Za-z0-9_-]{20,}$/;
  const validId = id => typeof id === "string" && idPattern.test(id);
  const validTab = Number.isSafeInteger(dataSheetId) && dataSheetId >= 0;
  if (requireTarget && (clasp.rootDir !== appDir || !validId(clasp.scriptId) ||
      !validId(clasp.parentId) || !validTab)) {
    throw new Error("Kiểm tra scriptId, parentId, rootDir và dataSheetId trước khi chạy clasp.");
  }
  return {
    parentId: validId(clasp.parentId) ? clasp.parentId : null,
    dataSheetId: validTab ? dataSheetId : null,
  };
}

// Chỉ lấy tài nguyên tĩnh, không sao chép cấu hình local hoặc tệp ẩn vào trang web.
function webFiles(webAppUrl = "") {
  if (typeof webAppUrl !== "string" ||
      (webAppUrl && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(webAppUrl))) {
    throw new Error("webAppUrl phải là URL /exec của Apps Script.");
  }
  const files = {};
  for (const entry of fs.readdirSync(frontend, { recursive: true, withFileTypes: true })) {
    const name = path.relative(frontend, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
    if (!entry.isFile() || (name !== ".nojekyll" &&
        (!/\.(html|css|js)$/.test(name) || /(^|\/)\.|\.(local|example)\./.test(name)))) continue;
    files[name] = read("front-end/" + name);
  }
  const service = "services/employeeService.js";
  const marker = 'apiBaseUrl: ""';
  if (!files[service]?.includes(marker)) throw new Error("Thiếu vị trí cấu hình Web App.");
  files[service] = files[service].replace(marker, "apiBaseUrl: " + JSON.stringify(webAppUrl));
  return files;
}

// HTML Service nhận một tệp HTML độc lập. Router vẫn nạp HTML và CSS theo từng trang.
function buildFrontend(files) {
  function asset(url) {
    const name = url.replace(/^\.\//, "");
    if (!Object.hasOwn(files, name)) throw new Error("Thiếu tài nguyên " + url);
    return files[name];
  }
  const routeData = (match, key, url) => {
    const mime = key === "styleUrl" ? "text/css" : "text/html";
    return key + ': "data:' + mime + ';charset=utf-8;base64,' +
      Buffer.from(asset(url), "utf8").toString("base64") + '"';
  };
  const html = files["index.html"]
    .replace(/<link rel="stylesheet" href="(\.\/[^"]+)"\s*\/?>/g,
      (_, url) => "<style>\n" + asset(url) + "\n</style>")
    .replace(/<script src="(\.\/[^"]+)"(?: defer)?><\/script>/g, (_, url) => {
      const js = asset(url).replace(/(templateUrl|styleUrl):\s*"(\.\/[^"]+)"/g, routeData);
      return "<script>\n" + js.replace(/<\/script/gi, "<\\/script") + "\n</script>";
    });
  if (/(?:src|href)="\.\/|(?:templateUrl|styleUrl):\s*["']\.\//.test(html)) {
    throw new Error("Giao diện Apps Script còn tham chiếu tệp cục bộ.");
  }
  return html;
}

// Tạo cấu hình riêng trong gói Apps Script. Không đưa scriptId vào mã trình duyệt.
function backendFiles(config = deploymentConfig()) {
  const files = {
    "appsscript.json": read("appsscript.json"),
    "front-end/index.html": buildFrontend(webFiles()),
    "backend/core/DeploymentConfig.gs":
      "const DEPLOYED_SPREADSHEET_ID_ = " + JSON.stringify(config.parentId) + ";\n" +
      "const EMPLOYEE_TAB_ = Object.freeze(" +
      JSON.stringify({ name: "Data", gid: config.dataSheetId }) + ");\n",
  };
  for (const folder of scriptFolders) {
    const dir = "backend/" + folder;
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(".gs")) continue;
      const name = dir + "/" + entry.name;
      if (Object.hasOwn(files, name)) throw new Error("Tệp trùng tên " + name);
      files[name] = read(name);
    }
  }
  return files;
}

// Giới hạn đầu ra và chặn tệp cũ hoặc liên kết lạ trước khi đồng bộ bằng clasp.
function writeFiles(folder, files) {
  if (!["dist/web", appDir].includes(folder)) throw new Error("Sai thư mục đích.");
  const target = path.join(root, folder);
  for (const dir of [path.join(root, "dist"), target]) {
    if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error("Đích build là liên kết.");
    }
  }
  fs.mkdirSync(target, { recursive: true });

  // Chỉ nhận diện tệp .gs cũ nếu gói mới có đúng tệp thay thế dưới backend/employee/.
  const previousFiles = [];
  for (const entry of fs.readdirSync(target, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(target, file).split(path.sep).join("/");
    if (entry.isSymbolicLink()) throw new Error("Liên kết trong gói build " + folder + "/" + name);
    if (entry.isDirectory() || (entry.isFile() && Object.hasOwn(files, name))) continue;

    const replacement = name.replace(/^backend\//, "backend/employee/");
    if (folder === appDir && entry.isFile() && name.endsWith(".gs") &&
        replacement !== name && Object.hasOwn(files, replacement)) {
      previousFiles.push(file);
      continue;
    }
    throw new Error("Kiểm tra tệp ngoài gói build trong " + folder + "/" + name);
  }
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(target, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  // Chỉ dọn bản cũ sau khi đã kiểm tra toàn bộ đích và ghi xong gói mới.
  for (const file of previousFiles) fs.unlinkSync(file);
  for (const dir of new Set(previousFiles.map(file => path.dirname(file)))) {
    if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  }
  console.log(folder + " (" + Object.keys(files).length + " tệp)");
}

function run(command) {
  if (!["build", "web", "backend", "prepare"].includes(command)) throw new Error("Lệnh build sai.");
  if (command === "build" || command === "web") {
    const webAppUrl = resolveWebAppUrl();
    writeFiles("dist/web", webFiles(webAppUrl));
    if (!webAppUrl) console.warn("Chưa cấu hình webAppUrl. Bản web chỉ dùng để kiểm thử giao diện.");
  }
  if (command !== "web") {
    const config = deploymentConfig(command === "prepare");
    writeFiles(appDir, backendFiles(config));
    if (!config.parentId || config.dataSheetId === null) console.warn("Bản build chưa gắn bảng tính.");
  }
}

if (require.main === module) run(process.argv[2]);
module.exports = { webFiles, buildFrontend, backendFiles, deploymentConfig, resolveWebAppUrl };
