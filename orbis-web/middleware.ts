import { auth } from "@/auth";
import { NextResponse } from "next/server";

export default auth((req) => {
  // Require login for Studio + Admin routes
  if (!req.auth) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/studio/:path*", "/admin/:path*"],
};
