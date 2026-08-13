import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  experimental: {
    turbopackFileSystemCacheForDev: false
  },
  allowedDevOrigins: [
    '10.60.244.101',
    '<DEV_TUNNEL>',
    '*.ngrok-free.dev',
    '*.ngrok-free.app',
    '*.ngrok.app',
    '*.ngrok.io',
    '*.lhr.life',
    '*.pinggy.link',
    '*.pinggy.io'
  ],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        // proxy to backend server
        destination: `http://10.60.244.101:3001/:path*`,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
