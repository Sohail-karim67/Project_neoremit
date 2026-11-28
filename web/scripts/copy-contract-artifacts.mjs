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
  "generated",
  "contracts",
);

await mkdir(outputDirectory, { recursive: true });

for (const contractName of ["MockUSDC", "CashoutVault"]) {
  const sourcePath = path.join(
    artifactsDirectory,
    `${contractName}.sol`,
    `${contractName}.json`,
  );
  const outputPath = path.join(outputDirectory, `${contractName}.json`);
  const artifact = JSON.parse(await readFile(sourcePath, "utf8"));

  if (!Array.isArray(artifact.abi)) {
    throw new Error(`Contract artifact ABI missing: ${sourcePath}`);
  }

  await writeFile(
    outputPath,
    JSON.stringify({ abi: artifact.abi }),
    "utf8",
  );
}
