export function configuredOwnerDiscordIds(): Set<string> {
  return new Set(
    (process.env.ORBIS_OWNER_DISCORD_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

export function webAdminRoleConfigured(): boolean {
  return Boolean(process.env.ORBIS_CLOUD_BASE_URL?.trim() && process.env.ORBIS_STOREFRONT_SECRET?.trim());
}

export function logOwnerEnvStartup(service: "orbis-web") {
  const g = globalThis as any;
  if (g.__orbisOwnerEnvStartupLogged) return;
  g.__orbisOwnerEnvStartupLogged = true;

  const ownerCount = configuredOwnerDiscordIds().size;
  const adminConfigured = webAdminRoleConfigured();
  console.info(
    `[Orbis] startup env validation service=${service} owner_id_count=${ownerCount} admin_role_configured=${adminConfigured}`,
  );
}
