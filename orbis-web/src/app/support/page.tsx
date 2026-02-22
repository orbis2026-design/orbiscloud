import { Card, CardContent } from "@/components/ui/card";

export default function SupportPage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="text-2xl font-semibold">Support</div>
        <p className="text-sm text-white/60">
          Need help with delivery or account linking? Contact support and include your Discord ID and package receipt.
        </p>
      </CardContent>
    </Card>
  );
}
