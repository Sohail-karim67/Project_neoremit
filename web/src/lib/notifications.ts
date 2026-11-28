import "server-only";

import { prisma } from "@/lib/prisma";

export async function createNotification(
  userId: string,
  category: string,
  title: string,
  message: string,
  href?: string,
) {
  return prisma.notification.create({
    data: { userId, category, title, message, href },
  });
}
