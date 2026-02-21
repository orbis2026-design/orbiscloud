import type { NextAuthOptions } from "next-auth";
import DiscordProvider from "next-auth/providers/discord";

// Minimal Discord auth (identify only). We only need a stable Discord user id.
export const authOptions: NextAuthOptions = {
  providers: [
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID ?? "",
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "identify" } },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, account, profile }) {
      // Persist OAuth access token + Discord user id into the JWT.
      if (account?.access_token) {
        token.accessToken = account.access_token;
      }
      if (profile && typeof (profile as any).id === "string") {
        token.discordId = (profile as any).id;
        token.discordUsername = (profile as any).username ?? token.discordUsername;
      }
      return token;
    },
    async session({ session, token }) {
      // Expose to server routes via getServerSession.
      session.accessToken = token.accessToken;
      session.discordId = token.discordId;
      session.discordUsername = token.discordUsername;
      return session;
    },
  },
};
