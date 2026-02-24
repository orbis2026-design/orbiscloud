import type { ReactNode } from "react";
import { auth } from "@/auth";
import { hasRole } from "@/lib/rbac";
import { SmartLink } from "@/components/smart-link";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  const role = (session?.user as any)?.role ?? "USER";

  const ok = hasRole(role, ["ADMIN"]);
  if (!ok) {
    return (
      <div className="space-y-4">
        <div className="text-2xl font-semibold">Admin</div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm text-white/70">
          You don’t have access to Admin.
        </div>
        <SmartLink href="/" className="text-sm underline decoration-white/20">
          Back to home
        </SmartLink>
      </div>
    );
  }

  const tabs = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/settings", label: "Settings" },
    { href: "/owner", label: "Owner" },
    { href: "/admin/diagnostics", label: "Diagnostics" },
    { href: "/admin/catalog", label: "Catalog" },
    { href: "/admin/code", label: "Code" },
    { href: "/admin/media", label: "Media" },
    { href: "/admin/ai-console", label: "AI Console" },
    { href: "/admin/design-console", label: "Design Console" },
    { href: "/admin/audit", label: "Audit" },
    { href: "/admin/transactions", label: "Transactions" },
    { href: "/admin/tebex-control", label: "Tebex Controls" },
    { href: "/admin/control/overview", label: "Control" },
    { href: "/admin/control/config", label: "Config Control" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <SmartLink
            key={t.href}
            href={t.href}
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/70 hover:bg-white/10"
          >
            {t.label}
          </SmartLink>
        ))}
        <div className="ml-auto text-xs text-white/45">Role: {role}</div>
      </div>

      {children}
    </div>
  );
}
