import { auth, signOut } from "@/auth";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

export async function AuthButtons() {
  const session = await auth();

  if (!session?.user) {
    return (
      <SmartLink
        href="/login"
        className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
      >
        Sign in
      </SmartLink>
    );
  }

  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <Button type="submit" variant="subtle" size="sm">
        Sign out
      </Button>
    </form>
  );
}
