import crypto from "crypto";
import { prisma } from "@/lib/db";

function normalizedEmail(discordId: string, email?: string | null): string {
  const value = email?.trim().toLowerCase();
  if (value) return value;
  return `discord-${discordId}@orbis.local`;
}

function normalizedUsername(discordId: string, username?: string | null): string {
  const base = (username?.trim() || `discord_${discordId}`).replace(/\s+/g, "_");
  return `${base}_${discordId}`.slice(0, 64);
}

export async function ensureDiscordUser(input: {
  discordId: string;
  username?: string | null;
  email?: string | null;
}) {
  const externalId = `discord:${input.discordId}`;
  const email = normalizedEmail(input.discordId, input.email);
  const username = normalizedUsername(input.discordId, input.username);

  const existing = await prisma.user.findUnique({ where: { id: externalId }, select: { id: true } });
  if (existing) {
    return prisma.user.update({
      where: { id: externalId },
      data: { email, username },
      select: { id: true },
    });
  }

  const emailOwner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (emailOwner) {
    return prisma.user.update({
      where: { id: emailOwner.id },
      data: { username },
      select: { id: true },
    });
  }

  return prisma.user.create({
    data: {
      id: externalId,
      email,
      username,
      passwordHash: crypto.randomUUID(),
      role: "USER",
    },
    select: { id: true },
  });
}
