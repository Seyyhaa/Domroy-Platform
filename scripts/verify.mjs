/** npm run verify: every automatic check in one go. Run "npm run dev" once first, so the packages are installed. */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checks = [
  ["Backend types, lint, format and tests", "npm run check", "backend"],
  ["Same sample data and chat rules on both sides", "npm run seed:export -- --check", "backend"],
  ["Frontend types", "npm run check", "frontend"],
  ["Frontend production build", "npm run build", "frontend"],
];
let failed = 0;
for (const [name, command, folder] of checks) {
  console.log(`\n=== ${name}`);
  if (spawnSync(command, { cwd: join(root, folder), stdio: "inherit", shell: true }).status !== 0) {
    failed++;
    console.error(`FAILED: ${name}`);
  }
}
console.log(failed ? `\n${failed} of ${checks.length} checks failed.` : `\nAll ${checks.length} checks passed.`);
process.exit(failed ? 1 : 0);
