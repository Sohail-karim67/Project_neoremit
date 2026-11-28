import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const contractsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const environmentPath = path.join(contractsDirectory, ".env");
const npmCli = process.env.npm_execpath;
const executable = npmCli
  ? process.execPath
  : process.platform === "win32"
    ? "npx.cmd"
    : "npx";
const args = npmCli
  ? [npmCli, "exec", "--", "hardhat", "node"]
  : ["hardhat", "node"];
const child = spawn(executable, args, {
  cwd: contractsDirectory,
  shell: !npmCli && process.platform === "win32",
  stdio: ["inherit", "pipe", "pipe"],
});

let waitingForAccountZeroKey = false;
let storedAccountZeroKey = false;

function saveDeployerKey(key) {
  const contents = fs.existsSync(environmentPath)
    ? fs.readFileSync(environmentPath, "utf8")
    : "";
  const lines = contents.replace(/^\uFEFF/, "").split(/\r?\n/);
  let replaced = false;
  const output = lines.flatMap((line) => {
    if (!/^DEPLOYER_PRIVATE_KEY=/.test(line)) return [line];
    if (replaced) return [];
    replaced = true;
    return [`DEPLOYER_PRIVATE_KEY=${key}`];
  });
  if (!replaced) output.push(`DEPLOYER_PRIVATE_KEY=${key}`);
  fs.writeFileSync(
    environmentPath,
    `${output.join("\n").replace(/\n+$/, "")}\n`,
    "utf8",
  );
  storedAccountZeroKey = true;
}

function forwardOutput(stream, destination) {
  const lines = createInterface({ input: stream });
  lines.on("line", (line) => {
    const plainLine = line.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");
    if (/^\s*Account #0:/.test(plainLine)) {
      waitingForAccountZeroKey = true;
    } else if (/^\s*Private Key:/i.test(plainLine)) {
      const match = plainLine.match(
        /^\s*Private Key:\s*(0x[0-9a-fA-F]{64})\s*$/i,
      );
      if (waitingForAccountZeroKey && match && !storedAccountZeroKey) {
        saveDeployerKey(match[1]);
      }
      waitingForAccountZeroKey = false;
      destination.write("Private Key: [redacted]\n");
      return;
    }
    destination.write(`${line.replace(/0x[0-9a-fA-F]{64}/g, "[redacted]")}\n`);
  });
}

forwardOutput(child.stdout, process.stdout);
forwardOutput(child.stderr, process.stderr);

child.on("error", (error) => {
  process.stderr.write(`Unable to start Hardhat node: ${error.message}\n`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (!storedAccountZeroKey && code === 0) {
    process.stderr.write("Hardhat exited before the local deploy key was captured.\n");
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? (signal ? 1 : 0);
  }
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
