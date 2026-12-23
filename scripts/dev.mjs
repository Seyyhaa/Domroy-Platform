/**
 * npm run dev: starts all of Domroy with one command.
 *   1. makes backend/.env and frontend/.env.local from the examples, if they are missing
 *   2. installs packages, if they are missing
 *   3. creates or updates the database and loads the sample data
 *   4. starts the API and the website, and stops both when you press Ctrl+C
 */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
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

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  stop(`Domroy needs Node 22.13 or newer. You have ${process.versions.node}. Get the LTS version from https://nodejs.org`);
}

for (const [from, to] of [
  [join(root, ".env.example"), join(backend, ".env")],
  [join(frontend, ".env.example"), join(frontend, ".env.local")],
]) {
  if (!existsSync(to)) {
    copyFileSync(from, to);
    console.log(`Created ${to.slice(root.length + 1)}`);
  }
}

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
const read = (file) => parseEnv(readFileSync(file, "utf8"));
const api = { ...read(join(backend, ".env")), ...process.env };
const web = { ...read(join(frontend, ".env.local")), ...process.env };
const apiPort = Number(api.PORT || 3000);
const webPort = 5173;
const env = {
  ...process.env,
  PORT: String(apiPort),
  CORS_ORIGIN: api.CORS_ORIGIN || `http://localhost:${webPort}`,
  NEXT_PUBLIC_API_URL: web.NEXT_PUBLIC_API_URL || `http://localhost:${apiPort}`,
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
const setup = spawnSync(process.execPath, ["--no-warnings", tsx, "src/db/setup.ts"], { cwd: backend, stdio: "inherit", env });
if (setup.status !== 0) stop("The database couldn't be prepared. The reason is above.");

const running = [];
let stopping = false;
function shutDown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of running) child.kill();
  setTimeout(() => process.exit(code), 1500).unref();
  process.exitCode = code;
}
function start(name, args, cwd, extra = {}) {
  const child = spawn(process.execPath, args, { cwd, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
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

start("api", ["--no-warnings", tsx, "watch", "--clear-screen=false", "src/index.ts"], backend, { NODE_NO_WARNINGS: "1" });
start("web", [next, "dev", "-p", String(webPort)], frontend);
console.log(`\nWebsite: http://localhost:${webPort}\nAPI:     http://localhost:${apiPort}/api/health\nPress Ctrl+C to stop both.\n`);
