import { productionOrigin } from "./lib/public-origin.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Inline only the validated public value, including in the sharing dialog.
  env: { NUTRISCULPT_PUBLIC_ORIGIN: productionOrigin(process.env) ?? "" },
  async headers() {
    return [
      ...["/admin/:path*", "/api/:path*"].map(source => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
