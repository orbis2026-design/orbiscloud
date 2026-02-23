import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { getActionSummary } from "@/lib/control-dashboard";

export default async function ActionControlPage({ params }: { params: Promise<{ actionId: string }> }) {
  const { actionId } = await params;
  const events = await getActionSummary(actionId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-semibold">Action {actionId}</div>
          <div className="mt-1 text-sm text-white/60">Trace replay across web trigger, queue lease, and execution ack events.</div>
        </div>
        <SmartLink href="/admin/control/overview" className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/75">Back to overview</SmartLink>
      </div>

      <Card>
        <CardContent>
          <div className="text-sm font-semibold">Linked events ({events.length})</div>
          <div className="mt-3 space-y-3">
            {events.map((event) => (
              <div key={event.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="text-xs text-white/50">{event.type} · {new Date(event.createdAt).toLocaleString()}</div>
                <pre className="mt-2 overflow-auto text-xs text-white/75">{JSON.stringify(event.metadata, null, 2)}</pre>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
