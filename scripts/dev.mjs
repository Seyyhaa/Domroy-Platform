/**
 * npm run dev: starts all of Domroy with one command.
 *   1. installs packages, if they are missing
 *   2. starts the API and the website, and stops both when you press Ctrl+C
 * Accounts and listings also need backend/.env, see backend/README.md.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const backend = join(root, "backend");
const frontend = join(root, "frontend");
const stop = (message) => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

const major = Number(process.versions.node.split(".")[0]);
if (major < 22) stop(`Domroy needs Node 22 or newer. You have ${process.versions.node}. Get the LTS version from https://nodejs.org`);

for (const [folder, needs] of [
  [backend, "node_modules/tsx/package.json"],
  [frontend, "node_modules/next/package.json"],
]) {
  if (existsSync(join(folder, needs))) continue;
  console.log(`Installing packages in ${folder.slice(root.length + 1)}. This happens once.`);
  const { status } = spawnSync("npm install", { cwd: folder, stdio: "inherit", shell: true });
  if (status !== 0) stop("The packages couldn't be installed. Check your internet connection and run this again.");
}

/* The API port comes from backend/.env, and the website is told the matching address. */
const settings = join(backend, ".env");
const api = { ...(existsSync(settings) && parseEnv(readFileSync(settings, "utf8"))), ...process.env };
const apiPort = Number(api.PORT || 3000);
const webPort = 5173;
const env = {
  ...process.env,
  PORT: String(apiPort),
  API_ORIGIN: process.env.API_ORIGIN || `http://localhost:${apiPort}`,
};

const isFree = (port) =>
  new Promise((resolve) => {
    const server = createServer()
      .once("error", () => resolve(false))
      .once("listening", () => server.close(() => resolve(true)))
      .listen(port);
  });
for (const [port, name] of [[apiPort, "API"], [webPort, "website"]]) {
  if (!(await isFree(port))) stop(`Port ${port} is already in use, so the ${name} can't start. Close the other program and try again.`);
}

const tsx = join(backend, "node_modules/tsx/dist/cli.mjs");
const next = join(frontend, "node_modules/next/dist/bin/next");
const data = spawnSync("npm run data", { cwd: frontend, stdio: "inherit", shell: true });
if (data.status !== 0) stop("The open data couldn't be copied. The reason is above.");

const running = [];
let stopping = false;
function shutDown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of running) child.kill();
  setTimeout(() => process.exit(code), 1500).unref();
  process.exitCode = code;
}
function start(name, args, cwd) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  running.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    let rest = "";
    stream.setEncoding("utf8").on("data", (text) => {
      const lines = (rest + text).split("\n");
      rest = lines.pop();
      for (const line of lines) if (line.trim()) console.log(`[${name}] ${line}`);
    });
  }
  child.on("exit", (code) => {
    if (!stopping) console.error(`\nThe ${name} stopped. Shutting down.`);
    shutDown(code ?? 1);
  });
}
process.on("SIGINT", () => shutDown());
process.on("SIGTERM", () => shutDown());

start("api", [tsx, "watch", "--clear-screen=false", "src/index.ts"], backend);
start("web", [next, "dev", "-p", String(webPort)], frontend);
console.log(`\nWebsite: http://localhost:${webPort}\nAPI:     http://localhost:${apiPort}/api/health\nPress Ctrl+C to stop both.\n`);
