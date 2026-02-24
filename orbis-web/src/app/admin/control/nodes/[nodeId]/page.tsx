import { notFound } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { SmartLink } from "@/components/smart-link";
import { generateTraceId, getNodeSummary } from "@/lib/control-dashboard";

export default async function NodeControlPage({ params }: { params: Promise<{ nodeId: string }> }) {
  const { nodeId } = await params;
  const traceId = generateTraceId("node");
  const data = await getNodeSummary({ nodeId, traceId });
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-semibold">Node {nodeId}</div>
          <div className="mt-1 text-sm text-white/60">
            Per-node heartbeat and cloud status details.
          </div>
        </div>
        <SmartLink
          href="/admin/control/overview"
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/75"
        >
          Back to overview
        </SmartLink>
      </div>

      <Card>
        <CardContent>
          <pre className="overflow-auto text-xs text-white/75">
            {JSON.stringify(data.node, null, 2)}
          </pre>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <div className="mb-2 text-xs text-white/50">last heartbeat event</div>
          <pre className="overflow-auto text-xs text-white/75">
            {JSON.stringify(data.heartbeat, null, 2)}
          </pre>
        </CardContent>
      </Card>
      <div className="font-mono text-xs text-white/45">traceId: {traceId}</div>
    </div>
  );
}
