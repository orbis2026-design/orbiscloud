import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { setAdminAuthCookie, verifyAdminPasscode } from "@/lib/admin-auth";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/admin";

  async function loginAction(formData: FormData) {
    "use server";
    const passcode = String(formData.get("passcode") ?? "");
    const safeNext = next.startsWith("/") ? next : "/admin";

    const ok = await verifyAdminPasscode(passcode);
    if (!ok) {
      redirect(`/login?next=${encodeURIComponent(safeNext)}&error=invalid`);
    }

    await setAdminAuthCookie();
    redirect(safeNext);
  }

  const hasError = sp.error === "invalid";

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardContent className="space-y-4">
          <div>
            <div className="text-xl font-semibold">Admin Login</div>
            <div className="mt-1 text-sm text-white/60">Enter your admin passcode to access protected panels.</div>
          </div>

          <form action={loginAction} className="space-y-3">
            <input
              type="password"
              name="passcode"
              required
              autoComplete="current-password"
              placeholder="Enter passcode"
              className="h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white/85"
            />
            {hasError ? <div className="text-xs text-rose-300">Invalid passcode.</div> : null}
            <button
              type="submit"
              className="block w-full rounded-xl border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-center text-sm text-emerald-100 hover:bg-emerald-300/15"
            >
              Sign in
            </button>
          </form>

          <div className="text-xs text-white/50">
            Return to the{" "}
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
