import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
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
    async jwt({ token, user }) {
      if (user) {
        token.uid = (user as any).id;
        token.username = (user as any).username ?? (user as any).name ?? "";
        token.role = (user as any).role ?? "USER";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = (token as any).uid;
        (session.user as any).username = (token as any).username;
        (session.user as any).role = (token as any).role;
      }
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
      await auditLog({
        actorUserId: (message.token as any)?.uid ?? null,
        actorEmail: (message.token as any)?.email ?? null,
        action: "auth.sign_out",
        targetType: "user",
        targetId: (message.token as any)?.uid ?? null,
      });
    },
  },
  trustHost: true,
});
