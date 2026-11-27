import "server-only";

import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

import { prisma } from "./prisma";
import { decryptPrivateKey } from "./wallet-encryption";

export async function getUserWalletClient(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      encryptedPrivateKey: true,
      walletAddress: true,
    },
  });

  if (!user) throw new Error("User not found");

  const account = privateKeyToAccount(
    decryptPrivateKey(user.encryptedPrivateKey),
  );
  if (account.address.toLowerCase() !== user.walletAddress.toLowerCase()) {
    throw new Error("Stored wallet address does not match private key");
  }

  return createWalletClient({
    account,
    chain: baseSepolia,
    transport: http(
      process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC ?? "https://sepolia.base.org",
    ),
  });
}
