import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/session";
import { verifyOwnerStepUpAction } from "@/app/owner/actions";

export default async function OwnerVerifyPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const params = await searchParams;
  const next = params?.next && params.next.startsWith("/") ? params.next : "/owner";

  async function action(formData: FormData) {
    "use server";
    await verifyOwnerStepUpAction(formData);
    redirect(next);
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <div className="text-2xl font-semibold">Owner Step-Up Verification</div>
        <div className="mt-1 text-sm text-white/60">Owner routes are gated with explicit step-up and risk checks.</div>
      </div>
      <Card>
        <CardContent className="space-y-4">
          <form action={action} className="space-y-3">
            <div className="text-xs text-white/60">Step-up code</div>
            <Input name="stepUpCode" type="password" required placeholder="Enter owner step-up code" />
            <Button type="submit" variant="subtle">Verify and Continue</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
