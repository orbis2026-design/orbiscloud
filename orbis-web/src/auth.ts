import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";
import { auditLog } from "@/lib/audit";
import { ensureDiscordUser } from "@/lib/auth-user";
import { hasActivePrivilegeSession } from "@/lib/mfa";
import { fetchStorefrontAccess } from "@/lib/orbis-cloud";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Discord({
      clientId: process.env.DISCORD_CLIENT_ID ?? "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "identify email" } },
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
      const configuredOwnerIds = new Set(
        (process.env.ORBIS_OWNER_DISCORD_IDS ?? "")
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean),
      );

      if (account?.provider === "discord") {
        if (account.access_token) token.accessToken = account.access_token;
        token.discordId =
          typeof (profile as any)?.id === "string" ? (profile as any).id : token.discordId;
        token.discordUsername =
          typeof (profile as any)?.username === "string"
            ? (profile as any).username
            : token.discordUsername;

        const discordId = String(token.discordId ?? "").trim();
        const discordUsername = String(token.discordUsername ?? "").trim();
        const accessToken = String(token.accessToken ?? "").trim();
        const discordEmail =
          typeof (profile as any)?.email === "string"
            ? (profile as any).email
            : typeof (user as any)?.email === "string"
              ? (user as any).email
              : undefined;

        if (discordId) {
          const dbUser = await ensureDiscordUser({
            discordId,
            username: discordUsername,
            email: discordEmail,
          });
          token.uid = dbUser.id;
        }

        if (discordId && accessToken) {
          try {
            const access = await fetchStorefrontAccess({ discordAccessToken: accessToken });
            const isConfiguredOwner = configuredOwnerIds.has(discordId);
            token.role = access.isAdmin || access.isOwner || isConfiguredOwner ? "ADMIN" : "USER";
            token.isOwner = access.isOwner || isConfiguredOwner;
          } catch {
            const isConfiguredOwner = configuredOwnerIds.has(discordId);
            token.role = isConfiguredOwner ? "ADMIN" : "USER";
            token.isOwner = isConfiguredOwner;
          }
        } else {
          const isConfiguredOwner = configuredOwnerIds.has(discordId);
          token.role = isConfiguredOwner ? "ADMIN" : "USER";
          token.isOwner = isConfiguredOwner;
        }

        token.username = token.discordUsername ?? token.username ?? "";
      }

      if (!(token as any).role) {
        const discordId = String((token as any).discordId ?? "").trim();
        const isConfiguredOwner = configuredOwnerIds.has(discordId);
        (token as any).role = (token as any).isOwner || isConfiguredOwner ? "ADMIN" : "USER";
      }

      return token;
    },
    async session({ session, token }) {
      const role = (token as any).role;
      const isOwner = Boolean((token as any).isOwner);
      const uid = (token as any).uid as string | undefined;
      let ownerStepUpRequired = false;
      if (role === "ADMIN" && uid) {
        const active = await hasActivePrivilegeSession({ userId: uid, scope: "OWNER" });
        ownerStepUpRequired = !Boolean(active);
      }

      if (session.user) {
        (session.user as any).id = uid;
        (session.user as any).username = (token as any).username;
        (session.user as any).role = role;
        (session.user as any).ownerStepUpRequired = ownerStepUpRequired;
        (session.user as any).isOwner = isOwner;
      }
      (session as any).accessToken = (token as any).accessToken;
      (session as any).discordId = (token as any).discordId;
      (session as any).discordUsername = (token as any).discordUsername;
      (session as any).ownerStepUpRequired = ownerStepUpRequired;
      (session as any).isOwner = isOwner;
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
