import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

export const transferSchema = z.object({
  recipient: z.string().trim().min(1),
  amount: z.union([z.string(), z.number()]),
});

export const cashoutSchema = z.object({
  amount: z.union([z.string(), z.number()]),
  bankName: z.string().trim().min(2).max(80),
  accountNumber: z
    .string()
    .trim()
    .regex(/^PK\d{2}[A-Z]{4}\d{16}$/, "Invalid Pakistani IBAN"),
  accountTitle: z.string().trim().min(2).max(80).optional(),
});
