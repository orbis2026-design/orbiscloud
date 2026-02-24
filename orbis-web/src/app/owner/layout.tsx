import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { SmartLink } from "@/components/smart-link";
import { requireOwnerAccess } from "@/lib/session";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  try {
    await requireOwnerAccess();
  } catch (error) {
    if (error instanceof Error && error.message === "Owner step-up required") {
      redirect("/owner/verify?next=/owner");
    }
    throw error;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-100">
        Owner command center: hardened controls for infrastructure, identity, and emergency operations.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SmartLink href="/owner" className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10">Command Center</SmartLink>
        <SmartLink href="/admin" className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10">Back to Admin</SmartLink>
      </div>
      {children}
    </div>
  );
}
