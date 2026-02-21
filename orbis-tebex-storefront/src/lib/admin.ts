export function getAdminDiscordIdSet(): Set<string> {
  const raw = process.env.ADMIN_DISCORD_IDS ?? "";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(ids);
}

export function isAdminDiscordId(discordId: string | undefined | null): boolean {
  if (!discordId) return false;
  const set = getAdminDiscordIdSet();
  if (set.size === 0) return false;
  return set.has(String(discordId));
}
