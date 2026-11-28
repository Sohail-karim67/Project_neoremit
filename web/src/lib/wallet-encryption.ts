import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

function getEncryptionKey(): Buffer {
  const configuredKey = process.env.WALLET_ENC_KEY;
  if (!configuredKey) throw new Error("WALLET_ENC_KEY is not configured");
  return createHash("sha256").update(configuredKey).digest();
}

export function encryptSensitiveValue(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(".");
}

export function decryptSensitiveValue(encryptedValue: string): string {
  const [ivPart, tagPart, ciphertextPart, ...extra] = encryptedValue.split(".");
  if (!ivPart || !tagPart || !ciphertextPart || extra.length > 0) {
    throw new Error("Invalid encrypted private key");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivPart, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return plaintext;
}

export function encryptPrivateKey(privateKey: `0x${string}`): string {
  return encryptSensitiveValue(privateKey);
}

export function decryptPrivateKey(encryptedPrivateKey: string): `0x${string}` {
  const plaintext = decryptSensitiveValue(encryptedPrivateKey);
  if (!/^0x[0-9a-fA-F]{64}$/.test(plaintext)) {
    throw new Error("Invalid decrypted private key");
  }
  return plaintext as `0x${string}`;
}
