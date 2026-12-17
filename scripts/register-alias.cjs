const Module = require("module");
const path = require("path");

const srcRoot = path.join(__dirname, "..", ".tmp-test", "src");
const originalResolve = Module._resolveFilename;

Module._resolveFilename = function (request, parent, isMain, options) {
  if (typeof request === "string" && request.startsWith("@/")) {
    request = path.join(srcRoot, request.slice(2));
  }
  return originalResolve.call(this, request, parent, isMain, options);
};
