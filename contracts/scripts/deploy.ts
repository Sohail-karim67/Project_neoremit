import fs from "node:fs";
import path from "node:path";
import hre from "hardhat";

function upsertEnvFile(
  filePath: string,
  values: Record<string, string>,
): void {
  const contents = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, "utf8")
    : "";
  const lines = contents.replace(/^\uFEFF/, "").split(/\r?\n/);
  const found = new Set<string>();
  const output = lines.flatMap((line) => {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (!match || !(match[1] in values)) return [line];
    if (found.has(match[1])) return [];
    found.add(match[1]);
    return [`${match[1]}=${values[match[1]]}`];
  });

  for (const [key, value] of Object.entries(values)) {
    if (!found.has(key)) output.push(`${key}=${value}`);
  }

  fs.writeFileSync(
    filePath,
    `${output.join("\n").replace(/\n+$/, "")}\n`,
    "utf8",
  );
}

async function main(): Promise<void> {
  const deployerPrivateKey = process.env.DEPLOYER_PRIVATE_KEY;
  if (!/^0x[0-9a-fA-F]{64}$/.test(deployerPrivateKey ?? "")) {
    throw new Error("DEPLOYER_PRIVATE_KEY is missing or invalid");
  }
  const [deployer] = await hre.ethers.getSigners();

  // Deploy MockUSDC with the deployer as administrator.
  const MockUSDC = await hre.ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy(deployer.address);
  await usdc.waitForDeployment();

  // Deploy the vault with the deployer as administrator.
  const CashoutVault = await hre.ethers.getContractFactory("CashoutVault");
  const vault = await CashoutVault.deploy(
    await usdc.getAddress(),
    deployer.address,
  );
  await vault.waitForDeployment();

  // Grant issuer and operator roles to the deployer.
  await (
    await usdc.grantRole(await usdc.ISSUER_ROLE(), deployer.address)
  ).wait();
  await (
    await vault.grantRole(await vault.OPERATOR_ROLE(), deployer.address)
  ).wait();

  // Grant the vault permission to burn USDC held by it.
  await (
    await usdc.grantRole(await usdc.BURNER_ROLE(), await vault.getAddress())
  ).wait();

  // Read compiled ABIs and write frontend deployment metadata.
  const usdcArtifact = await hre.artifacts.readArtifact("MockUSDC");
  const vaultArtifact = await hre.artifacts.readArtifact("CashoutVault");
  const deploymentAddresses = {
    MockUSDC: { address: await usdc.getAddress() },
    CashoutVault: { address: await vault.getAddress() },
  };

  const outputDirectory = path.resolve(
    __dirname,
    "..",
    "..",
    "web",
    "src",
    "contracts",
  );
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(outputDirectory, "MockUSDC.json"),
    `${JSON.stringify({ abi: usdcArtifact.abi }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outputDirectory, "CashoutVault.json"),
    `${JSON.stringify({ abi: vaultArtifact.abi }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(outputDirectory, "deployments.json"),
    `${JSON.stringify(deploymentAddresses, null, 2)}\n`,
  );

  const isLocal =
    hre.network.name === "localhost" || hre.network.name === "hardhat";
  const webEnvironmentPath = path.resolve(
    __dirname,
    "..",
    "..",
    "web",
    ".env",
  );
  const networkConfig = isLocal
    ? {
        CHAIN_ID: "31337",
        RPC_URL: "http://127.0.0.1:8545",
        EXPLORER_URL: "",
      }
    : {
        CHAIN_ID: String(hre.network.config.chainId ?? 84532),
        RPC_URL:
          process.env.BASE_SEPOLIA_RPC ?? "https://sepolia.base.org",
        EXPLORER_URL: "https://sepolia.basescan.org",
      };
  upsertEnvFile(webEnvironmentPath, {
    MOCK_USDC_ADDRESS: deploymentAddresses.MockUSDC.address,
    CASHOUT_VAULT_ADDRESS: deploymentAddresses.CashoutVault.address,
    ...networkConfig,
    ...(isLocal
      ? {
          ISSUER_PRIVATE_KEY: deployerPrivateKey,
          OPERATOR_PRIVATE_KEY: deployerPrivateKey,
          RELAYER_PRIVATE_KEY: deployerPrivateKey,
        }
      : {}),
  });

  console.log(`MockUSDC: ${await usdc.getAddress()}`);
  console.log(`CashoutVault: ${await vault.getAddress()}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
