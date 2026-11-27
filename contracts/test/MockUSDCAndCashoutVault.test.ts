import { expect } from "chai";
import { ethers } from "hardhat";

describe("MockUSDC and CashoutVault", function () {
  async function deployFixture() {
    const [admin, issuer, operator, user, unauthorized] =
      await ethers.getSigners();

    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const usdc = await MockUSDC.deploy(admin.address);
    await usdc.waitForDeployment();

    const CashoutVault = await ethers.getContractFactory("CashoutVault");
    const vault = await CashoutVault.deploy(
      await usdc.getAddress(),
      admin.address,
    );
    await vault.waitForDeployment();

    const issuerRole = await usdc.ISSUER_ROLE();
    const burnerRole = await usdc.BURNER_ROLE();
    const operatorRole = await vault.OPERATOR_ROLE();

    await usdc.grantRole(issuerRole, issuer.address);
    await usdc.grantRole(burnerRole, await vault.getAddress());
    await vault.grantRole(operatorRole, operator.address);

    return {
      usdc,
      vault,
      admin,
      issuer,
      operator,
      user,
      unauthorized,
      issuerRole,
      burnerRole,
      operatorRole,
    };
  }

  it("allows only the issuer role to mint", async function () {
    const { usdc, issuer, unauthorized } = await deployFixture();

    await expect(
      usdc.connect(unauthorized).mint(unauthorized.address, 1_000_000),
    ).to.be.revertedWithCustomError(usdc, "AccessControlUnauthorizedAccount");

    await usdc.connect(issuer).mint(unauthorized.address, 1_000_000);
    expect(await usdc.balanceOf(unauthorized.address)).to.equal(1_000_000);
  });

  it("supports ERC20 transfers", async function () {
    const { usdc, issuer, user, unauthorized } = await deployFixture();

    await usdc.connect(issuer).mint(user.address, 5_000_000);
    await usdc.connect(user).transfer(unauthorized.address, 2_000_000);

    expect(await usdc.balanceOf(user.address)).to.equal(3_000_000);
    expect(await usdc.balanceOf(unauthorized.address)).to.equal(2_000_000);
  });

  it("locks tokens in the vault and allows only an operator to complete", async function () {
    const { usdc, vault, issuer, operator, user, unauthorized } =
      await deployFixture();
    const amount = 3_000_000;
    const detailsHash = ethers.keccak256(ethers.toUtf8Bytes("bank details"));

    await usdc.connect(issuer).mint(user.address, amount);
    await usdc.connect(user).approve(await vault.getAddress(), amount);

    await expect(
      vault.connect(user).requestCashout(amount, detailsHash),
    )
      .to.emit(vault, "CashoutRequested")
      .withArgs(1n, user.address, amount, detailsHash);

    expect(await usdc.balanceOf(await vault.getAddress())).to.equal(amount);
    expect(await usdc.balanceOf(user.address)).to.equal(0);

    await expect(
      vault.connect(unauthorized).completeCashout(1),
    ).to.be.revertedWithCustomError(
      vault,
      "AccessControlUnauthorizedAccount",
    );

    await expect(vault.connect(operator).completeCashout(1))
      .to.emit(vault, "CashoutCompleted")
      .withArgs(1n);

    const request = await vault.requests(1);
    expect(request.status).to.equal(1);
  });

  it("burning a completed cashout reduces supply", async function () {
    const { usdc, vault, issuer, operator, user } = await deployFixture();
    const amount = 2_500_000;
    const detailsHash = ethers.ZeroHash;

    await usdc.connect(issuer).mint(user.address, amount);
    await usdc.connect(user).approve(await vault.getAddress(), amount);
    await vault.connect(user).requestCashout(amount, detailsHash);

    const supplyBefore = await usdc.totalSupply();
    await vault.connect(operator).completeCashout(1);

    expect(await usdc.balanceOf(await vault.getAddress())).to.equal(0);
    expect(await usdc.totalSupply()).to.equal(supplyBefore - BigInt(amount));
  });

  it("refunds held tokens and rejects unauthorized refund calls", async function () {
    const { usdc, vault, issuer, operator, user, unauthorized } =
      await deployFixture();
    const amount = 1_250_000;

    await usdc.connect(issuer).mint(user.address, amount);
    await usdc.connect(user).approve(await vault.getAddress(), amount);
    await vault.connect(user).requestCashout(amount, ethers.ZeroHash);

    await expect(
      vault.connect(unauthorized).refundCashout(1),
    ).to.be.revertedWithCustomError(
      vault,
      "AccessControlUnauthorizedAccount",
    );

    await expect(vault.connect(operator).refundCashout(1))
      .to.emit(vault, "CashoutRefunded")
      .withArgs(1n);

    expect(await usdc.balanceOf(user.address)).to.equal(amount);
    expect(await usdc.balanceOf(await vault.getAddress())).to.equal(0);
  });

  it("rejects zero amounts and finalized requests", async function () {
    const { usdc, vault, issuer, operator, user } = await deployFixture();
    const amount = 750_000;

    await expect(
      vault.connect(user).requestCashout(0, ethers.ZeroHash),
    ).to.be.revertedWithCustomError(vault, "ZeroAmount");

    await usdc.connect(issuer).mint(user.address, amount);
    await usdc.connect(user).approve(await vault.getAddress(), amount);
    await vault.connect(user).requestCashout(amount, ethers.ZeroHash);
    await vault.connect(operator).completeCashout(1);

    await expect(
      vault.connect(operator).completeCashout(1),
    ).to.be.revertedWithCustomError(vault, "RequestNotPending");
    await expect(
      vault.connect(operator).refundCashout(1),
    ).to.be.revertedWithCustomError(vault, "RequestNotPending");
  });
});
