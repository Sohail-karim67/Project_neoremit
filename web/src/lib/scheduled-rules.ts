import "server-only";

import { z } from "zod";
import { getAddress, isAddress } from "viem";

import { prisma } from "@/lib/prisma";
import { transferFromUser } from "@/lib/chain";

const scheduledTransferSchema = z.object({
  dueAt: z.string().datetime(),
  amount: z.string().regex(/^[1-9]\d*$/, "Amount must be positive base units"),
  recipientUserId: z.string().optional(),
  recipientEmail: z.string().email().optional(),
  recipientAddress: z.string().refine(isAddress).optional(),
}).refine(
  (value) =>
    Boolean(
      value.recipientUserId ||
      value.recipientEmail ||
      value.recipientAddress,
    ),
  "A recipient is required",
);

export interface ScheduledRuleRun {
  ruleId: string;
  status: "not_due" | "completed" | "failed";
  message?: string;
}

export async function runDueScheduledRules(
  userId: string,
): Promise<ScheduledRuleRun[]> {
  const rules = await prisma.rule.findMany({
    where: { userId, type: "SCHEDULED", active: true },
    orderBy: { id: "asc" },
  });
  const results: ScheduledRuleRun[] = [];

  for (const rule of rules) {
    let configValue: unknown;
    try {
      configValue = JSON.parse(rule.config);
    } catch {
      results.push({
        ruleId: rule.id,
        status: "failed",
        message: "Scheduled rule configuration is invalid JSON",
      });
      continue;
    }

    if (
      typeof configValue !== "object" ||
      configValue === null ||
      !("dueAt" in configValue)
    ) {
      results.push({ ruleId: rule.id, status: "not_due" });
      continue;
    }

    const parsed = scheduledTransferSchema.safeParse(configValue);
    if (!parsed.success) {
      results.push({
        ruleId: rule.id,
        status: "failed",
        message: parsed.error.issues[0]?.message ?? "Invalid scheduled rule",
      });
      continue;
    }

    if (new Date(parsed.data.dueAt).getTime() > Date.now()) {
      results.push({ ruleId: rule.id, status: "not_due" });
      continue;
    }

    const claimed = await prisma.rule.updateMany({
      where: { id: rule.id, userId, active: true },
      data: { active: false },
    });
    if (claimed.count !== 1) continue;

    let txHash: `0x${string}` | null = null;
    try {
      let recipientAddress = parsed.data.recipientAddress;
      let recipientUserId = parsed.data.recipientUserId;

      if (parsed.data.recipientUserId || parsed.data.recipientEmail) {
        const recipient = await prisma.user.findFirst({
          where: parsed.data.recipientUserId
            ? { id: parsed.data.recipientUserId }
            : { email: parsed.data.recipientEmail!.toLowerCase() },
          select: { id: true, walletAddress: true },
        });
        if (!recipient) throw new Error("Scheduled recipient was not found");
        if (recipient.id === userId) {
          throw new Error("Scheduled transfer cannot target your own account");
        }
        recipientUserId = recipient.id;
        recipientAddress = getAddress(recipient.walletAddress);
      }

      if (!recipientAddress) {
        throw new Error("Scheduled recipient address is missing");
      }

      txHash = await transferFromUser(
        userId,
        recipientAddress as `0x${string}`,
        parsed.data.amount,
      );

      const records = [
        prisma.transaction.create({
          data: {
            userId,
            type: "TRANSFER_OUT",
            amount: parsed.data.amount,
            status: "COMPLETED",
            txHash,
            counterpartyId: recipientUserId ?? null,
          },
        }),
      ];
      if (recipientUserId) {
        records.push(
          prisma.transaction.create({
            data: {
              userId: recipientUserId,
              type: "TRANSFER_IN",
              amount: parsed.data.amount,
              status: "COMPLETED",
              txHash,
              counterpartyId: userId,
            },
          }),
        );
      }
      await prisma.$transaction(records);
      results.push({ ruleId: rule.id, status: "completed" });
    } catch (error) {
      if (!txHash) {
        await prisma.rule.updateMany({
          where: { id: rule.id, userId, active: false },
          data: { active: true },
        });
      }
      results.push({
        ruleId: rule.id,
        status: "failed",
        message:
          error instanceof Error
            ? error.message
            : "Scheduled transfer failed",
      });
    }
  }

  return results;
}
