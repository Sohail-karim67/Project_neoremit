import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { createHash, createCipheriv, randomBytes } from "node:crypto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const prisma = new PrismaClient();

function encryptPrivateKey(privateKey: `0x${string}`): string {
  const keyValue = process.env.WALLET_ENC_KEY;
  if (!keyValue) throw new Error("WALLET_ENC_KEY is required");

  const key = createHash("sha256").update(keyValue).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(privateKey, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(".");
}

async function createDemoUser(
  name: string,
  email: string,
  password: string,
) {
  const privateKey = generatePrivateKey();
  const walletAddress = privateKeyToAccount(privateKey).address;
  const passwordHash = await bcrypt.hash(password, 12);

  return prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      walletAddress,
      encryptedPrivateKey: encryptPrivateKey(privateKey),
    },
    create: {
      email,
      name,
      passwordHash,
      walletAddress,
      encryptedPrivateKey: encryptPrivateKey(privateKey),
    },
  });
}

async function main(): Promise<void> {
  try {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required");
    }

    const ali = await createDemoUser(
      "Ali (Dubai)",
      "ali@demo.neoremit",
      "AliDemo123!",
    );
    await createDemoUser(
      "Ayesha (Gilgit)",
      "ayesha@demo.neoremit",
      "AyeshaDemo123!",
    );

    await prisma.transaction.deleteMany({
      where: {
        userId: ali.id,
        type: "DEPOSIT",
        status: "COMPLETED",
        amount: "500000000",
      },
    });
    await prisma.transaction.create({
      data: {
        userId: ali.id,
        type: "DEPOSIT",
        amount: "500000000",
        fiatAmount: "500",
        fiatCurrency: "USD",
        fxRate: "280",
        feeAmount: "5000000",
        status: "COMPLETED",
      },
    });

    await prisma.reserveEntry.deleteMany({
      where: { reason: "DEMO_ALI_USD_500" },
    });
    await prisma.reserveEntry.create({
      data: {
        delta: "495000000",
        reason: "DEMO_ALI_USD_500",
      },
    });

    await prisma.rule.deleteMany({
      where: {
        userId: ali.id,
        type: "SCHEDULED",
      },
    });
    await prisma.rule.create({
      data: {
        userId: ali.id,
        type: "SCHEDULED",
        active: true,
        config: JSON.stringify({
          startHour: 8,
          endHour: 22,
          allowedDays: [0, 1, 2, 3, 4, 5, 6],
        }),
      },
    });

    console.log("Demo users:");
    console.log("  Ali (Dubai): ali@demo.neoremit / AliDemo123!");
    console.log("  Ayesha (Gilgit): ayesha@demo.neoremit / AyeshaDemo123!");
  } finally {
    await prisma.$disconnect();
  }
}

void main();
