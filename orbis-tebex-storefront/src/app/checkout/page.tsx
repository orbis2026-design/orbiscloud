import { Suspense } from "react";
import CheckoutClient from "./checkout-client";

function Fallback() {
  return (
    <div className="rounded-3xl border border-white/10 bg-card p-6">
      <div className="text-sm text-white/70">Preparing checkout…</div>
    </div>
  );
}

export default function CheckoutPage() {
  // useSearchParams() is used in the client component; wrapping in Suspense avoids
  // the missing-suspense CSR bailout error during prerender/export.
  return (
    <Suspense fallback={<Fallback />}>
      <CheckoutClient />
    </Suspense>
  );
}
