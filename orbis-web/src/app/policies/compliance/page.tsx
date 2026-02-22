import { Card, CardContent } from "@/components/ui/card";

export default function CompliancePage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <h1 className="text-2xl font-semibold">Store Compliance</h1>
        <p className="text-sm text-white/65">
          Purchases are cosmetic and quality-of-life focused. We do not market competitive gameplay advantage.
        </p>
        <p className="text-sm text-white/65">Not affiliated with Mojang/Microsoft.</p>
      </CardContent>
    </Card>
  );
}
