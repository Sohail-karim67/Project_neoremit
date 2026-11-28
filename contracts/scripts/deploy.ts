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
  const isLocal =
    hre.network.name === "localhost" || hre.network.name === "hardhat";
  const isFuji = hre.network.name === "fuji";
  if (!isLocal && !isFuji) {
    throw new Error(`Unsupported deployment network: ${hre.network.name}`);
  }
  const [deployer] = await hre.ethers.getSigners();
  if (isFuji) {
    if (
      deployer.address.toLowerCase() ===
      "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266"
    ) {
      throw new Error("Refusing Fuji deployment with Hardhat default account #0");
    }
    const network = await hre.ethers.provider.getNetwork();
    if (network.chainId !== 43113n) {
      throw new Error("Refusing deployment: RPC is not Avalanche Fuji");
    }
    const balance = await hre.ethers.provider.getBalance(deployer.address);
    const minimumBalance = hre.ethers.parseEther("0.09");
    if (balance < minimumBalance) {
      throw new Error(
        "Fuji deployer must have at least 0.09 AVAX; deployment stopped",
      );
    }
  }

  // Deploy MockUSDC with the deployer as administrator.
  const MockUSDC = await hre.ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy(deployer.address);
  await usdc.waitForDeployment();
  console.log(`MockUSDC deployed at: ${await usdc.getAddress()}`);

  // Deploy the vault with the deployer as administrator.
  const CashoutVault = await hre.ethers.getContractFactory("CashoutVault");
  const vault = await CashoutVault.deploy(
    await usdc.getAddress(),
    deployer.address,
  );
  await vault.waitForDeployment();
  console.log(`CashoutVault deployed at: ${await vault.getAddress()}`);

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

  const webEnvironmentPath = path.resolve(
    __dirname,
    "..",
    "..",
    "web",
    isLocal ? ".env.local" : ".env",
  );
  const networkConfig = isLocal
    ? {
        CHAIN_ID: "31337",
        RPC_URL: "http://127.0.0.1:8545",
        EXPLORER_URL: "",
        NEXT_PUBLIC_CHAIN_ID: "31337",
        NEXT_PUBLIC_EXPLORER_URL: "",
      }
    : {
        CHAIN_ID: "43113",
        RPC_URL:
          process.env.FUJI_RPC_URL ??
          "https://api.avax-test.network/ext/bc/C/rpc",
        EXPLORER_URL: "https://testnet.snowtrace.io",
        NEXT_PUBLIC_CHAIN_ID: "43113",
        NEXT_PUBLIC_EXPLORER_URL: "https://testnet.snowtrace.io",
      };
  upsertEnvFile(webEnvironmentPath, {
    MOCK_USDC_ADDRESS: deploymentAddresses.MockUSDC.address,
    CASHOUT_VAULT_ADDRESS: deploymentAddresses.CashoutVault.address,
    ...networkConfig,
    ...(isLocal || isFuji
      ? {
          ISSUER_PRIVATE_KEY: deployerPrivateKey,
          OPERATOR_PRIVATE_KEY: deployerPrivateKey,
          RELAYER_PRIVATE_KEY: deployerPrivateKey,
        }
      : {}),
  });

}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
