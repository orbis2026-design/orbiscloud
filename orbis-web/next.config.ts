import type { NextConfig } from "next";

const devOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((v) => v.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(devOrigins.length ? { allowedDevOrigins: devOrigins } : {}),
  experimental: {
    // App Router is default in Next 15. Keep server actions enabled.
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  images: {
    // Local uploads live in /public/uploads; allow same-origin.
    remotePatterns: [],
  },
  async headers() {
    // Security headers: CSP is intentionally conservative. Adjust as you add embeds.
    const isProd = process.env.NODE_ENV === "production";
    const csp = [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), camera=()" },
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" }] : []),
          ...(isProd ? [{ key: "Content-Security-Policy", value: csp }] : []),
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/battle-pass", destination: "/store/category/passes", permanent: true },
      { source: "/legal", destination: "/terms", permanent: true },
      { source: "/store", has: [{ type: "query", key: "c", value: "ranks" }], destination: "/store/category/ranks", permanent: true },
      { source: "/store", has: [{ type: "query", key: "c", value: "crates" }], destination: "/store/category/crates", permanent: true },
      { source: "/store", has: [{ type: "query", key: "c", value: "passes" }], destination: "/store/category/passes", permanent: true },
      { source: "/store", has: [{ type: "query", key: "c", value: "orbs" }], destination: "/store/category/orbs", permanent: true },
    ];
  },
};

export default nextConfig;
