import "server-only";

import { prisma } from "@/lib/prisma";

const USDC_DECIMALS = BigInt(1000000);

const tierLimits = {
  0: {
    daily: BigInt(100) * USDC_DECIMALS,
    monthly: BigInt(500) * USDC_DECIMALS,
  },
  1: {
    daily: BigInt(5000) * USDC_DECIMALS,
    monthly: BigInt(25000) * USDC_DECIMALS,
  },
} as const;

export async function getUserLimitSnapshot(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { kycTier: true },
  });
  if (!user) throw new Error("User not found");

  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      type: { in: ["TRANSFER_OUT", "CASHOUT"] },
      status: { in: ["PENDING", "COMPLETED"] },
      createdAt: { gte: monthStart },
    },
    select: { amount: true, createdAt: true },
  });

  const dailyUsed = transactions
    .filter((transaction) => transaction.createdAt >= dayStart)
    .reduce((sum, transaction) => sum + BigInt(transaction.amount), BigInt(0));
  const monthlyUsed = transactions.reduce(
    (sum, transaction) => sum + BigInt(transaction.amount),
    BigInt(0),
  );
  const limits = user.kycTier >= 1 ? tierLimits[1] : tierLimits[0];

  return {
    tier: user.kycTier,
    daily: {
      used: dailyUsed.toString(),
      limit: limits.daily.toString(),
      remaining: (limits.daily > dailyUsed ? limits.daily - dailyUsed : BigInt(0)).toString(),
    },
    monthly: {
      used: monthlyUsed.toString(),
      limit: limits.monthly.toString(),
      remaining: (limits.monthly > monthlyUsed ? limits.monthly - monthlyUsed : BigInt(0)).toString(),
    },
  };
}

export async function enforceUserLimits(userId: string, amount: bigint) {
  const snapshot = await getUserLimitSnapshot(userId);
  const dailyUsed = BigInt(snapshot.daily.used);
  const monthlyUsed = BigInt(snapshot.monthly.used);
  const dailyLimit = BigInt(snapshot.daily.limit);
  const monthlyLimit = BigInt(snapshot.monthly.limit);

  if (dailyUsed + amount > dailyLimit) {
    throw new Error("Transfer exceeds your KYC tier daily limit");
  }
  if (monthlyUsed + amount > monthlyLimit) {
    throw new Error("Transfer exceeds your KYC tier monthly limit");
  }
  return {
    dailyNearLimit: dailyUsed + amount >= dailyLimit * BigInt(80) / BigInt(100),
    monthlyNearLimit: monthlyUsed + amount >= monthlyLimit * BigInt(80) / BigInt(100),
  };
}
