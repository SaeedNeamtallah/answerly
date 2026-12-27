import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  async redirects() {
    return [
      {
        source: "/onboarding",
        destination: "/dashboard",
        permanent: false,
      },
      {
        source: "/ai-settings",
        destination: "/admin/settings",
        permanent: false,
      },
      {
        source: "/telegram-bots",
        destination: "/bots?channel=telegram",
        permanent: false,
      },
      {
        source: "/whatsapp-bots",
        destination: "/bots?channel=whatsapp",
        permanent: false,
      },
      {
        source: "/admin/stats",
        destination: "/admin",
        permanent: false,
      },
      {
        source: "/admin/roles",
        destination: "/admin/companies",
        permanent: false,
      },
      {
        source: "/admin/errors",
        destination: "/admin/bots?filter=errors",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*/",
        destination: (process.env.BACKEND_URL || "http://localhost:8000") + "/:path*/",
      },
      {
        source: "/api/:path*",
        destination: (process.env.BACKEND_URL || "http://localhost:8000") + "/:path*",
      },
    ];
  },
};

export default nextConfig;
