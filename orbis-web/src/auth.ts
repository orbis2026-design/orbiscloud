import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Discord from "next-auth/providers/discord";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Discord({
      clientId: process.env.DISCORD_CLIENT_ID ?? "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "identify" } },
    }),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase();
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;

        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.username,
          role: user.role,
          username: user.username,
        } as any;
      },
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
        token.role = token.role ?? "USER";
      }

      if (user) {
        token.uid = (user as any).id ?? token.uid;
        token.username = (user as any).username ?? (user as any).name ?? token.username ?? "";
        token.role = (user as any).role ?? token.role ?? "USER";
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
      return session;
    },
  },
  events: {
    async signIn(message) {
      // message.user exists for credentials
      await auditLog({
        actorUserId: (message.user as any)?.id ?? null,
        actorEmail: message.user?.email ?? null,
        action: "auth.sign_in",
        targetType: "user",
        targetId: (message.user as any)?.id ?? null,
        metadata: { provider: message.account?.provider ?? "credentials" },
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
