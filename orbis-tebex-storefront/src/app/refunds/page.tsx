export default function RefundsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Refund Policy</h1>
      <div className="rounded-3xl border border-white/10 bg-card p-6 text-sm text-white/70">
        <p>
          This is a placeholder refund policy. Digital goods typically have limited refund eligibility. Replace this
          page with your real policy before launch.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5">
          <li>Contact support if your purchase did not deliver.</li>
          <li>Refunds may be denied after goods are delivered or consumed.</li>
          <li>Chargebacks may lead to account restriction.</li>
        </ul>
      </div>
    </div>
  );
}
