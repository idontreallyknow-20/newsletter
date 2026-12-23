/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Fixed when the site is built, so a page made again later still counts visits.
  env: { ON_VERCEL: process.env.VERCEL ? '1' : '' },
  // Next 15 streams <title> and meta tags into <body> for most user agents.
  // Render them in <head> for every request so crawlers and link previews always see them.
  htmlLimitedBots: /.*/,
  // Share pictures read these from disk while they're drawn. The build can't see
  // that from the code, and leaves them out of the live site unless they're named.
  outputFileTracingIncludes: {
    '/share/**': ['./app/share/*.png', './app/share/*.ttf', './public/art/*.svg'],
  },
  async headers() {
    return [
      // Their address carries a stamp of the drawing, so a changed one is a new address.
      { source: '/art/:file', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}` /* only the dev server evaluates code */,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https:",
              "font-src 'self' data:",
              "connect-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              'upgrade-insecure-requests',
            ].join('; '),
          },
        ],
      },
    ]
  },
}

export default nextConfig
