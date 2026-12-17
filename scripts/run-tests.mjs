import { execFileSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const tscBin = path.join(root, "node_modules", "typescript", "bin", "tsc");

execFileSync(process.execPath, [tscBin, "-p", "tsconfig.test.json"], {
  cwd: root,
  stdio: "inherit",
});

try {
  execFileSync(
    process.execPath,
    ["--test", "-r", "./scripts/register-alias.cjs", ".tmp-test/src/__tests__/codecontext.test.js"],
    { cwd: root, stdio: "inherit" }
  );
} catch (err) {
  process.exit(typeof err?.status === "number" ? err.status : 1);
}
