import { auth } from "@/auth";
import { NextResponse } from "next/server";

function ownerIdentityFailed(req: Parameters<Parameters<typeof auth>[0]>[0]) {
  const pathname = req.nextUrl.pathname;
  if (!pathname.startsWith("/owner")) return false;

  const role = (req.auth?.user as any)?.role;
  const isOwner = Boolean((req.auth?.user as any)?.isOwner ?? (req.auth as any)?.isOwner);

  return role !== "ADMIN" || !isOwner;
}

function ownerStepUpRequired(req: Parameters<Parameters<typeof auth>[0]>[0]) {
  const pathname = req.nextUrl.pathname;
  if (!pathname.startsWith("/owner") || pathname.startsWith("/owner/verify")) return false;
  return Boolean(
    (req.auth?.user as any)?.ownerStepUpRequired ?? (req.auth as any)?.ownerStepUpRequired,
  );
}

export default auth((req) => {
  if (!req.auth) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  if (ownerIdentityFailed(req)) {
    const url = req.nextUrl.clone();
    url.pathname = "/admin";
    return NextResponse.redirect(url);
  }

  if (ownerStepUpRequired(req)) {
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
