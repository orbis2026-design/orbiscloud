import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";

export default function PoliciesPage() {
  return (
    <Card>
      <CardContent className="space-y-3">
        <h1 className="text-2xl font-semibold">Policies</h1>
        <p className="text-sm text-white/65">Review store policies before checkout.</p>
        <div className="grid gap-2 md:grid-cols-2">
          <SmartLink href="/terms" className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm hover:bg-white/10">Terms of Service</SmartLink>
          <SmartLink href="/privacy" className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm hover:bg-white/10">Privacy Policy</SmartLink>
          <SmartLink href="/refunds" className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm hover:bg-white/10">Refund Policy</SmartLink>
          <SmartLink href="/policies/compliance" className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm hover:bg-white/10">EULA & Compliance</SmartLink>
        </div>
      </CardContent>
    </Card>
  );
}
