import type { NextConfig } from "next";

/**
 * Optional same-origin API proxy for production. With API_PROXY_TARGET=https://<backend> (and NEXT_PUBLIC_API_URL=""),
 * the browser talks to /api/* on the Vercel domain and Vercel forwards it to the Django backend — so the login cookie
 * is first-party (Safari & strict browsers block cross-site cookies between two different *.vercel.app projects).
 * Not needed when both run under one domain (app.example.com + api.example.com) or in local development.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/$/, "")

const nextConfig: NextConfig = {
  async rewrites() {
    if (!apiProxyTarget) return []
    // /admin (Django Admin) + its CSS/JS under /static share the same first-party session cookie as /api
    return ["/api/:path*", "/admin", "/admin/:path*", "/static/:path*"].map((source) => ({
      source,
      destination: `${apiProxyTarget}${source}`,
    }))
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
