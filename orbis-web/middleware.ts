import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { OWNER_STEP_UP_COOKIE } from "@/lib/owner-security";

function ownerSecurityFailed(req: Parameters<Parameters<typeof auth>[0]>[0]) {
  const pathname = req.nextUrl.pathname;
  if (!pathname.startsWith("/owner") || pathname.startsWith("/owner/verify")) return false;

  const role = (req.auth?.user as any)?.role;
  if (role !== "ADMIN") return true;

  const stepUp = req.cookies.get(OWNER_STEP_UP_COOKIE)?.value;
  if (stepUp !== "1") return true;

  const allowedIps = (process.env.OWNER_ALLOWED_IPS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  if (allowedIps.length > 0 && !allowedIps.includes(ip)) return true;

  const maxRisk = Number(process.env.OWNER_MAX_RISK_SCORE ?? "40");
  const risk = Number(req.headers.get("x-orbis-risk-score") ?? "0");
  if (Number.isFinite(risk) && risk > maxRisk) return true;

  return false;
}

export default auth((req) => {
  // Require login for Studio + Admin + Owner routes
  if (!req.auth) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  if (ownerSecurityFailed(req)) {
    const url = req.nextUrl.clone();
    url.pathname = "/owner/verify";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/studio/:path*", "/admin/:path*", "/owner/:path*"],
};
