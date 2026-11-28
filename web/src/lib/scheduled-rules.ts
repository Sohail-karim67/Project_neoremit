import "server-only";

import { z } from "zod";
import { getAddress, isAddress } from "viem";

import { prisma } from "@/lib/prisma";
import { transferFromUser } from "@/lib/chain";
import { isBasename, resolveBasename } from "@/lib/basenames";
import { enforceUserLimits } from "@/lib/limits";

const scheduledTransferSchema = z.object({
  dueAt: z.string().datetime().optional(),
  monthlyDay: z.number().int().min(1).max(28).optional(),
  nextRunAt: z.string().datetime().optional(),
  amount: z.string().regex(/^[1-9]\d*$/, "Amount must be positive base units"),
  recipientUserId: z.string().optional(),
  recipientEmail: z.string().email().optional(),
  recipientAddress: z.string().refine(isAddress).optional(),
  recipientBasename: z.string().refine(isBasename).optional(),
}).refine(
  (value) =>
    Boolean(value.dueAt || value.nextRunAt) &&
    Boolean(
      value.recipientUserId ||
      value.recipientEmail ||
      value.recipientAddress ||
      value.recipientBasename,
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

    if (typeof configValue !== "object" || configValue === null) {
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

    const dueAt = parsed.data.nextRunAt ?? parsed.data.dueAt;
    if (!dueAt || new Date(dueAt).getTime() > Date.now()) {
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

      if (parsed.data.recipientBasename) {
        recipientAddress = await resolveBasename(parsed.data.recipientBasename) ?? undefined;
        if (!recipientAddress) throw new Error("Name-based recipients are not supported on the active network");
        const recipient = await prisma.user.findUnique({
          where: { walletAddress: recipientAddress },
          select: { id: true },
        });
        if (recipient?.id === userId) throw new Error("Scheduled transfer cannot target your own account");
        recipientUserId = recipient?.id;
      }

      if (!recipientAddress) {
        throw new Error("Scheduled recipient address is missing");
      }

      await enforceUserLimits(userId, BigInt(parsed.data.amount));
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
      if (recipientUserId) {
        await prisma.notification.create({
          data: {
            userId: recipientUserId,
            category: "TRANSFER_RECEIVED",
            title: "Money received",
            message: "You received a scheduled transfer.",
            href: "/insights",
          },
        });
      }
      if (parsed.data.monthlyDay) {
        const now = new Date();
        const nextRunAt = new Date(Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth() + 1,
          parsed.data.monthlyDay,
          9,
        )).toISOString();
        await prisma.rule.update({
          where: { id: rule.id },
          data: {
            config: JSON.stringify({ ...parsed.data, nextRunAt }),
            active: true,
          },
        });
      }
      results.push({ ruleId: rule.id, status: "completed" });
    } catch (error) {
      const nextRunAt = parsed.data.monthlyDay
        ? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, parsed.data.monthlyDay, 9)).toISOString()
        : null;
      await prisma.rule.updateMany({
        where: { id: rule.id, userId, active: false },
        data: nextRunAt
          ? { active: true, config: JSON.stringify({ ...parsed.data, nextRunAt }) }
          : { active: !txHash },
      });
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
