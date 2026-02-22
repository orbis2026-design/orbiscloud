import { auth, signOut } from "@/auth";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

export async function AuthButtons() {
  const session = await auth();

  if (!session?.user) {
    return (
      <SmartLink
        href="/login"
        className="inline-flex h-9 items-center rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white/80 hover:bg-white/10"
      >
        Login
      </SmartLink>
    );
  }

  return (
    <form
      className="inline-flex"
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <Button type="submit" variant="subtle" size="sm" className="h-9 px-3">
        Sign out
      </Button>
    </form>
  );
}
