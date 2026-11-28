import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const webDirectory = path.resolve(scriptDirectory, "..");
const repositoryDirectory = path.resolve(webDirectory, "..");
const artifactsDirectory = path.join(
  repositoryDirectory,
  "contracts",
  "artifacts",
  "contracts",
);
const outputDirectory = path.join(
  webDirectory,
  "src",
  "contracts",
);
const deploymentPath = path.join(outputDirectory, "deployments.json");

await mkdir(outputDirectory, { recursive: true });

let deployments = {};
try {
  deployments = JSON.parse(await readFile(deploymentPath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

for (const contractName of ["MockUSDC", "CashoutVault"]) {
  const sourcePath = path.join(
    artifactsDirectory,
    `${contractName}.sol`,
    `${contractName}.json`,
  );
  const outputPath = path.join(outputDirectory, `${contractName}.json`);
  const artifact = JSON.parse(await readFile(sourcePath, "utf8"));
  const address = deployments[contractName]?.address ?? null;

  if (!Array.isArray(artifact.abi)) {
    throw new Error(`Contract artifact ABI missing: ${sourcePath}`);
  }
  if (
    address !== null &&
    (typeof address !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(address))
  ) {
    throw new Error(`Deployment address is invalid for ${contractName}`);
  }

  await writeFile(
    outputPath,
    `${JSON.stringify({ abi: artifact.abi }, null, 2)}\n`,
    "utf8",
  );
  deployments[contractName] = { address };
}

await writeFile(
  deploymentPath,
  `${JSON.stringify(deployments, null, 2)}\n`,
  "utf8",
);
