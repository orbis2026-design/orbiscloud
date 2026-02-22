import { Card, CardContent } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="text-2xl font-semibold">Privacy</div>
        <p className="text-sm text-white/60">
          Placeholder route. Document what you store (sessions, IPs in audit logs, webhook metadata).
        </p>
      </CardContent>
    </Card>
  );
}
