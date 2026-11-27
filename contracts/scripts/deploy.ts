import fs from "node:fs";
import path from "node:path";
import hre from "hardhat";

async function main(): Promise<void> {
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
  await usdc.grantRole(await usdc.ISSUER_ROLE(), deployer.address);
  await vault.grantRole(await vault.OPERATOR_ROLE(), deployer.address);

  // Grant the vault permission to burn USDC held by it.
  await usdc.grantRole(await usdc.BURNER_ROLE(), await vault.getAddress());

  // Read compiled ABIs and write frontend deployment metadata.
  const usdcArtifact = await hre.artifacts.readArtifact("MockUSDC");
  const vaultArtifact = await hre.artifacts.readArtifact("CashoutVault");
  const deployment = {
    MockUSDC: {
      address: await usdc.getAddress(),
      abi: usdcArtifact.abi,
    },
    CashoutVault: {
      address: await vault.getAddress(),
      abi: vaultArtifact.abi,
    },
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
    path.join(outputDirectory, "deployments.json"),
    `${JSON.stringify(deployment, null, 2)}\n`,
  );

  console.log(`MockUSDC: ${await usdc.getAddress()}`);
  console.log(`CashoutVault: ${await vault.getAddress()}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
