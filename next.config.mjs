/** @type {import('next').NextConfig} */

// Baseline security headers applied to every route. The CSP is intentionally
// pragmatic for a Next.js App Router app (Next injects framework inline
// scripts/styles); 'unsafe-inline' on script/style is required without a nonce
// pipeline, but framing, sniffing, and referrer leakage are all locked down.
const ContentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "connect-src 'self'",
  'upgrade-insecure-requests',
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: ContentSecurityPolicy },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Keep Octokit (and Prisma) as runtime CommonJS requires instead of bundling
  // them. Bundling @octokit/* into the server chunks breaks at build time with
  // "Class extends value undefined" due to ESM/CJS interop; externalizing fixes
  // it and is the recommended handling for these native/hybrid packages.
  serverExternalPackages: [
    '@octokit/app',
    '@octokit/rest',
    '@octokit/webhooks',
    '@prisma/client',
    'prisma',
  ],
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
