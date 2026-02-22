import { Card, CardContent } from "@/components/ui/card";

export default function RefundsPage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <h1 className="text-2xl font-semibold">Refund Policy</h1>
        <p className="text-sm text-white/65">Refund requests are reviewed by support. Digital delivery timing and account linkage are validated per request.</p>
      </CardContent>
    </Card>
  );
}
