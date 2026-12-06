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
    // /admin (Django Admin) + its CSS/JS under /static share the same first-party session cookie as /api.
    // Django URLs end in "/", so the "…/" rules come first and keep the slash (see skipTrailingSlashRedirect).
    // ("/admin/:path+/" needs ≥ 1 segment: with :path* the bare "/admin/" became "/admin//", which Vercel 308s back.)
    return ["/admin/", "/admin/:path+/", "/admin/:path*", "/admin", "/api/:path*", "/static/:path*"].map((source) => ({
      source,
      destination: `${apiProxyTarget}${source}`,
    }))
  },
  // Next normally strips a trailing "/" with a 308, but Django (/admin/login/) adds it back → endless redirects.
  // Pages of the app itself don't use trailing slashes, so turning the redirect off changes nothing for them.
  skipTrailingSlashRedirect: true,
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
