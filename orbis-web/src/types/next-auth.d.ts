import "next-auth";

declare module "next-auth" {
  interface Session {
    accessToken?: string;
    discordId?: string;
    discordUsername?: string;
    ownerStepUpRequired?: boolean;
    isOwner?: boolean;
    roleCheckedAt?: number;
    user?: {
      id: string;
      username: string;
      role: "USER" | "EDITOR" | "ADMIN";
      ownerStepUpRequired?: boolean;
      isOwner?: boolean;
      email?: string | null;
      name?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    username?: string;
    role?: "USER" | "EDITOR" | "ADMIN";
    accessToken?: string;
    discordId?: string;
    discordUsername?: string;
    isOwner?: boolean;
    roleCheckedAt?: number;
  }
}
