import { Card, CardContent } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <h1 className="text-2xl font-semibold">Terms of Service</h1>
        <p className="text-sm text-white/65">By purchasing, you agree to package delivery and support terms for digital goods.</p>
      </CardContent>
    </Card>
  );
}
