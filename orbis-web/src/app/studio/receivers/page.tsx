import ReceiverLookupClient from "./receiver-lookup-client";

export default function StudioReceiversPage() {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-2xl font-semibold">Receivers</div>
        <div className="mt-1 text-sm text-white/60">Validate linked Minecraft identities before store fulfillment actions.</div>
      </div>

      <ReceiverLookupClient />
    </div>
  );
}
