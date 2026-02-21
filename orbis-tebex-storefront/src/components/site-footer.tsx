import { getSiteConfig } from "@/lib/site-config";
import { RouteLoaderLink } from "@/components/route-loading";

export async function SiteFooter() {
  const cfg = await getSiteConfig();
  const footer = (cfg as any)?.footer ?? {};
  const links = Array.isArray(footer?.links) ? footer.links : [];

  return (
    <footer className="mt-10 border-t border-white/10 bg-black/10">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-white/70">
            <span className="font-medium text-white/85">{cfg.brand.name}</span>
            <span className="text-white/45"> · </span>
            <span className="text-white/55">{String(footer?.disclaimer ?? "Not associated with Mojang or Microsoft.")}</span>
          </div>

          {links.length ? (
            <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-white/55">
              {links.map((l: any) => {
                const label = typeof l?.label === "string" ? l.label : "Link";
                const href = typeof l?.href === "string" ? l.href : "/";

                // External
                if (/^https?:\/\//i.test(href)) {
                  return (
                    <a key={label + href} href={href} target="_blank" rel="noreferrer" className="hover:text-white">
                      {label}
                    </a>
                  );
                }

                return (
                  <RouteLoaderLink key={label + href} href={href} className="hover:text-white">
                    {label}
                  </RouteLoaderLink>
                );
              })}
            </nav>
          ) : null}
        </div>

        <div className="mt-6 text-xs text-white/40">
          Payments are processed by Tebex. Chargebacks and refunds are handled according to the store policy.
        </div>
      </div>
    </footer>
  );
}
