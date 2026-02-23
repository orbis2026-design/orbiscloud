import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";
import { auditLog } from "@/lib/audit";
import { hasActivePrivilegeSession } from "@/lib/mfa";

function isAdminDiscordId(discordId?: string | null) {
  if (!discordId) return false;
  const raw = process.env.ORBIS_ADMIN_DISCORD_IDS ?? "";
  const allow = raw
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return allow.includes(discordId);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Discord({
      clientId: process.env.DISCORD_CLIENT_ID ?? "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "identify" } },
    }),
  ],
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account?.provider === "discord") {
        if (account.access_token) token.accessToken = account.access_token;
        token.discordId = typeof (profile as any)?.id === "string" ? (profile as any).id : token.discordId;
        token.discordUsername =
          typeof (profile as any)?.username === "string" ? (profile as any).username : token.discordUsername;
        token.uid = token.uid ?? `discord:${token.discordId ?? "unknown"}`;
        token.role = isAdminDiscordId(token.discordId as string | undefined) ? "ADMIN" : "USER";
        token.username = token.discordUsername ?? token.username ?? "";
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = (token as any).uid;
        (session.user as any).username = (token as any).username;
        (session.user as any).role = (token as any).role;
      }
      (session as any).accessToken = (token as any).accessToken;
      (session as any).discordId = (token as any).discordId;
      (session as any).discordUsername = (token as any).discordUsername;

      const uid = (token as any)?.uid as string | undefined;
      (session as any).privilegeActive = await hasActivePrivilegeSession(uid ?? null);

      return session;
    },
  },
  events: {
    async signIn(message) {
      await auditLog({
        actorUserId: (message.user as any)?.id ?? null,
        actorEmail: message.user?.email ?? null,
        action: "auth.sign_in",
        targetType: "user",
        targetId: (message.user as any)?.id ?? null,
        metadata: { provider: message.account?.provider ?? "discord" },
      });
    },
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      await auditLog({
        actorUserId: (token as any)?.uid ?? null,
        actorEmail: (token as any)?.email ?? null,
        action: "auth.sign_out",
        targetType: "user",
        targetId: (token as any)?.uid ?? null,
      });
    },
  },
  trustHost: true,
});
