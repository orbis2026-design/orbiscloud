import type { DefaultSession } from "next-auth";

/**
 * NextAuth module augmentation.
 *
 * We stash a few Discord identity fields on the JWT (server-side) and expose
 * them on the Session object for API route auth.
 */
declare module "next-auth" {
  interface Session extends DefaultSession {
    accessToken?: string;
    discordId?: string;
    discordUsername?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    discordId?: string;
    discordUsername?: string;
  }
}
