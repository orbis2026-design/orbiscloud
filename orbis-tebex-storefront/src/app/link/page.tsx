import { Suspense } from "react";
import LinkClient from "./link-client";

function Fallback() {
  return (
    <div className="rounded-3xl border border-white/10 bg-card p-6">
      <div className="text-sm text-white/70">Loading account linking…</div>
    </div>
  );
}

export default function LinkPage() {
  // useSearchParams() is used in the client component; wrapping in Suspense avoids
  // the missing-suspense CSR bailout error during prerender/export.
  return (
    <Suspense fallback={<Fallback />}>
      <LinkClient />
    </Suspense>
  );
}
