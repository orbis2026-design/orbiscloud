import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";
import { auditLog } from "@/lib/audit";
import { ensureDiscordUser } from "@/lib/auth-user";
import { hasActivePrivilegeSession, warnPrivilegeSessionSchemaOnStartup } from "@/lib/mfa";
import { fetchStorefrontAccess } from "@/lib/orbis-cloud";
import { configuredOwnerDiscordIds, logOwnerEnvStartup } from "@/lib/owner-config";

logOwnerEnvStartup("orbis-web");
void warnPrivilegeSessionSchemaOnStartup();

const ROLE_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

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
      const configuredOwnerIds = configuredOwnerDiscordIds();
      const now = Date.now();
      const isSignInInvocation = account?.provider === "discord";
      const previousRole = (token as any).role === "ADMIN" ? "ADMIN" : "USER";
      const roleCheckedAt = Number((token as any).roleCheckedAt ?? 0);
      const shouldRefreshRoles =
        isSignInInvocation ||
        !Number.isFinite(roleCheckedAt) ||
        roleCheckedAt <= 0 ||
        now - roleCheckedAt >= ROLE_REFRESH_INTERVAL_MS;

      if (isSignInInvocation) {
        if (account.access_token) token.accessToken = account.access_token;
        token.discordId =
          typeof (profile as any)?.id === "string" ? (profile as any).id : token.discordId;
        token.discordUsername =
          typeof (profile as any)?.username === "string"
            ? (profile as any).username
            : token.discordUsername;

        const discordId = String(token.discordId ?? "").trim();
        const discordUsername = String(token.discordUsername ?? "").trim();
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

        token.username = token.discordUsername ?? token.username ?? "";
      }

      if (shouldRefreshRoles) {
        const discordId = String(token.discordId ?? "").trim();
        const accessToken = String(token.accessToken ?? "").trim();
        const isConfiguredOwner = configuredOwnerIds.has(discordId);

        if (discordId && accessToken) {
          try {
            const access = await fetchStorefrontAccess({ discordAccessToken: accessToken });
            token.role = access.isAdmin || access.isOwner || isConfiguredOwner ? "ADMIN" : "USER";
            token.isOwner = access.isOwner || isConfiguredOwner;
          } catch {
            token.role = isConfiguredOwner ? "ADMIN" : "USER";
            token.isOwner = isConfiguredOwner;
          }
        } else {
          token.role = isConfiguredOwner ? "ADMIN" : "USER";
          token.isOwner = isConfiguredOwner;
        }

        (token as any).roleCheckedAt = now;
      }

      if (!(token as any).role) {
        (token as any).role = (token as any).isOwner ? "ADMIN" : "USER";
      }
      if (!Number.isFinite(Number((token as any).roleCheckedAt))) {
        (token as any).roleCheckedAt = now;
      }

      const currentRole = (token as any).role === "ADMIN" ? "ADMIN" : "USER";
      const transition = `${previousRole}->${currentRole}`;
      if (token.discordId && (transition === "USER->ADMIN" || transition === "ADMIN->USER")) {
        await auditLog({
          actorUserId: (token as any).uid ?? null,
          actorEmail: (token as any).email ?? null,
          action: "auth.role_transition",
          targetType: "user",
          targetId: (token as any).uid ?? null,
          metadata: {
            discordId: token.discordId,
            fromRole: previousRole,
            toRole: currentRole,
            transition,
          },
        });
      }

      return token;
    },
    async session({ session, token }) {
      const role = (token as any).role;
      const isOwner = Boolean((token as any).isOwner);
      const uid = (token as any).uid as string | undefined;
      let ownerStepUpRequired = false;
      if (role === "ADMIN" && uid) {
        try {
          const active = await hasActivePrivilegeSession({ userId: uid, scope: "OWNER" });
          ownerStepUpRequired = !Boolean(active);
        } catch (error) {
          console.warn({
            event: "owner_mfa_lookup_failed",
            operation: "auth.session.hasActivePrivilegeSession",
            fallback: "owner_step_up_required",
            message: error instanceof Error ? error.message : String(error),
          });
          ownerStepUpRequired = true;
        }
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
      (session as any).roleCheckedAt = (token as any).roleCheckedAt;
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
