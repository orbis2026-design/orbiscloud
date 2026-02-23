import {
  activateOwnerStepUpAction,
  applyTebexPolicyAction,
  getPolicyForPage,
  rollbackTebexPolicyAction,
} from "@/app/admin/tebex-control/actions";

export default async function TebexControlPage() {
  const data = await getPolicyForPage();
  const policy = data.policy;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tebex Owner Controls</h1>
        <p className="mt-1 text-sm text-white/65">Owner-only guarded controls for webhook intake and fulfillment policy.</p>
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-3">
        <h2 className="text-lg font-medium">Current policy</h2>
        <div className="text-sm text-white/75">Mode: {policy.webhook_mode}</div>
        <div className="text-sm text-white/75">Strict UUID required: {String(policy.strict_uuid_required)}</div>
        <div className="text-sm text-white/75">Replay lock behavior: {policy.replay_lock_behavior}</div>
        <div className="text-sm text-white/75">Cooldown seconds: {policy.cooldown_seconds}</div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-3">
        <h2 className="text-lg font-medium">OWNER step-up</h2>
        <form action={activateOwnerStepUpAction} className="space-y-3">
          <input name="code" placeholder="Step-up code" className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2" />
          <button className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm">Activate step-up</button>
        </form>
      </section>

      <section className="rounded-2xl border border-amber-300/30 bg-amber-200/5 p-5 space-y-3">
        <h2 className="text-lg font-medium">Apply policy change</h2>
        <form action={applyTebexPolicyAction} className="space-y-3">
          <select name="webhookMode" defaultValue={policy.webhook_mode} className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2">
            <option value="enabled">enabled</option>
            <option value="paused">paused</option>
          </select>
          <select
            name="strictUuidRequired"
            defaultValue={policy.strict_uuid_required ? "true" : "false"}
            className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2"
          >
            <option value="true">strict_uuid_required=true</option>
            <option value="false">strict_uuid_required=false</option>
          </select>
          <select
            name="replayLockBehavior"
            defaultValue={policy.replay_lock_behavior}
            className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2"
          >
            <option value="enforce">enforce</option>
            <option value="log_only">log_only</option>
          </select>
          <input
            type="number"
            name="cooldownSeconds"
            min={0}
            defaultValue={policy.cooldown_seconds}
            className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2"
          />
          <input name="ticketId" placeholder="Linked ticket ID" className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2" />
          <textarea name="reason" placeholder="Reason for change" className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2" />
          <input
            name="confirmation"
            placeholder="Type: APPLY TEBEX POLICY"
            className="w-full rounded-xl border border-red-300/40 bg-black/20 px-3 py-2"
          />
          <button className="rounded-xl border border-amber-300/40 bg-amber-200/20 px-4 py-2 text-sm">Apply guarded change</button>
        </form>
      </section>

      <section className="rounded-2xl border border-red-300/30 bg-red-200/5 p-5 space-y-3">
        <h2 className="text-lg font-medium">Rollback last known good policy</h2>
        <form action={rollbackTebexPolicyAction} className="space-y-3">
          <input name="ticketId" placeholder="Linked ticket ID" className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2" />
          <textarea name="reason" placeholder="Rollback reason" className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2" />
          <input
            name="confirmation"
            placeholder="Type: ROLLBACK TEBEX POLICY"
            className="w-full rounded-xl border border-red-300/40 bg-black/20 px-3 py-2"
          />
          <button className="rounded-xl border border-red-300/40 bg-red-200/20 px-4 py-2 text-sm">Rollback policy</button>
        </form>
      </section>
    </div>
  );
}
