import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error("Run this script through `npm run local`.");
}

const rpcUrl = "http://127.0.0.1:8545";
const repositoryDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const children = new Set();
let stopping = false;

function startNpm(args, options = {}) {
  const child = spawn(process.execPath, [npmCli, ...args], {
    stdio: "inherit",
    ...options,
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  return child;
}

function startLocalNode() {
  const child = spawn(
    process.execPath,
    [path.join(repositoryDirectory, "contracts", "scripts", "start-node.mjs")],
    {
      cwd: repositoryDirectory,
      stdio: ["inherit", "pipe", "pipe"],
    },
  );
  children.add(child);
  child.once("exit", () => children.delete(child));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));

  const ready = new Promise((resolve, reject) => {
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      process.stdout.write(`${line}\n`);
      if (line.includes(`Started HTTP and WebSocket JSON-RPC server at ${rpcUrl}`)) {
        resolve();
      }
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      reject(new Error(`Hardhat node exited before readiness (code ${code}).`));
    });
  });
  return { child, ready };
}

function runNpm(args) {
  return new Promise((resolve, reject) => {
    const child = startNpm(args);
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`npm command failed with exit code ${code}`));
    });
  });
}

async function stopChildren() {
  stopping = true;
  const running = [...children];
  for (const child of running) child.kill("SIGTERM");
  await Promise.all(
    running.map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null) return resolve();
          child.once("exit", resolve);
          setTimeout(() => {
            if (child.exitCode === null) child.kill("SIGKILL");
            resolve();
          }, 5_000).unref();
        }),
    ),
  );
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (stopping) return;
    void stopChildren().finally(() => {
      process.exitCode = signal === "SIGINT" ? 130 : 143;
    });
  });
}

try {
  console.log("1/4 Starting the local Hardhat node...");
  const node = startLocalNode();
  await node.ready;

  console.log("2/4 Deploying contracts and writing local environment settings...");
  await runNpm([
    "run",
    "deploy:local",
    "--workspace",
    "@neoremit/contracts",
  ]);

  console.log("3/4 Syncing contract ABIs and applying database migrations...");
  await runNpm([
    "run",
    "contracts:sync",
    "--workspace",
    "@neoremit/web",
  ]);
  await runNpm(["run", "db:deploy", "--workspace", "@neoremit/web"]);

  console.log("4/4 Starting the web app. Press Ctrl+C to stop both services.");
  await new Promise((resolve, reject) => {
    const webProcess = spawn(
      process.execPath,
      [
        path.join(
          repositoryDirectory,
          "node_modules",
          "next",
          "dist",
          "bin",
          "next",
        ),
        "dev",
      ],
      {
        cwd: path.join(repositoryDirectory, "web"),
        env: { ...process.env, NEXT_DIST_DIR: ".next-local" },
        stdio: "inherit",
      },
    );
    children.add(webProcess);
    webProcess.once("exit", () => children.delete(webProcess));
    webProcess.once("error", reject);
    webProcess.once("exit", (code) => {
      if (code === 0 || stopping) resolve();
      else reject(new Error(`Web app exited with code ${code}`));
    });
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Local startup failed.");
  process.exitCode = 1;
} finally {
  await stopChildren();
}
