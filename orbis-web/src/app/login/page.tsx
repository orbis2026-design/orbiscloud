import { z } from "zod";
import { signIn } from "@/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SmartLink } from "@/components/smart-link";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  next: z.string().optional(),
});

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/studio";

  async function action(formData: FormData) {
    "use server";
    const input = {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      next: String(formData.get("next") ?? ""),
    };
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      return;
    }
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: parsed.data.next || "/studio",
    });
  }

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardContent className="space-y-4">
          <div>
            <div className="text-xl font-semibold">Sign in</div>
            <div className="mt-1 text-sm text-white/60">Use Discord for customer checkout identity, or staff credentials for Studio/Admin.</div>
          </div>

          <SmartLink href="/api/auth/signin/discord" className="block rounded-xl border border-sky-300/20 bg-sky-300/10 px-3 py-2 text-center text-sm text-sky-100 hover:bg-sky-300/15">
            Continue with Discord
          </SmartLink>

          <form action={action} className="space-y-3">
            <input type="hidden" name="next" value={next} />
            <div className="space-y-1">
              <label className="text-xs text-white/60">Email</label>
              <Input name="email" type="email" placeholder="admin@orbis.local" required />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-white/60">Password</label>
              <Input name="password" type="password" required />
            </div>
            <Button type="submit" className="w-full">
              Continue
            </Button>
          </form>

          <div className="text-xs text-white/50">
            Not staff? Browse the{" "}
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
