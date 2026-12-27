export default {
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ['mysql2', 'web-push', 'nodemailer', 'otpauth'],
  outputFileTracingIncludes: { '/*': ['./config/pricing.csv'] },
  experimental: { cpus: 2 },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com" +
              (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '') +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.razorpay.com; frame-src https://*.razorpay.com; connect-src 'self' https://*.razorpay.com https://*.razorpay.in" +
              (process.env.NODE_ENV === 'development' ? ' ws:' : '') +
              "; form-action 'self' https://*.razorpay.com",
          },
        ],
      },
    ]
  },
}
