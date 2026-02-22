import { auth, signOut } from "@/auth";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

export async function AuthButtons() {
  const session = await auth();

  if (!session?.user) {
    return <>
      <SmartLink
        href="/api/auth/signin/discord"
        className="rounded-xl border border-sky-300/20 bg-sky-300/10 px-3 py-2 text-sm text-sky-100 hover:bg-sky-300/15"
      >
        Discord login
      </SmartLink>
      <SmartLink
        href="/login"
        className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
      >
        Staff login
      </SmartLink>
    </>;
  }

  return (
    <form
      className="inline-flex"
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <Button type="submit" variant="subtle" size="sm" className="h-9">
        Sign out
      </Button>
    </form>
  );
}
