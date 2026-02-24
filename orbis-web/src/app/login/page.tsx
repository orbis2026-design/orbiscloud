import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { signIn } from "@/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/admin";

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardContent className="space-y-4">
          <div>
            <div className="text-xl font-semibold">Login</div>
            <div className="mt-1 text-sm text-white/60">
              Staff login only. Sign in with Discord to access admin and owner tooling.
            </div>
          </div>


          <form
            action={async () => {
              "use server";
              await signIn("discord", { redirectTo: next });
            }}
          >
            <button
              type="submit"
              className="block w-full rounded-xl border border-sky-300/20 bg-sky-300/10 px-3 py-2 text-center text-sm text-sky-100 hover:bg-sky-300/15"
            >
              Continue with Discord
            </button>
          </form>

          <div className="text-xs text-white/50">
            Customer checkout now uses Minecraft username-only header login. Return to the{" "}
            <SmartLink href="/store" className="underline decoration-white/20 hover:decoration-white/60">
              store
            </SmartLink>
            .
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
