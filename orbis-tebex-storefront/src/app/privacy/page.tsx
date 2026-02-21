export default function PrivacyPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <div className="rounded-3xl border border-white/10 bg-card p-6 text-sm text-white/70">
        <p>
          This storefront uses Discord OAuth for linking and Tebex for payments. Replace this placeholder with your real
          privacy policy.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5">
          <li>We store your Discord ID for entitlement delivery.</li>
          <li>Payment details are handled by Tebex and payment providers.</li>
          <li>You can request data removal via support.</li>
        </ul>
      </div>
    </div>
  );
}
