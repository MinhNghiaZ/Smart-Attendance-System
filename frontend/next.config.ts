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
    '<DEV_TUNNEL>',
    '*.ngrok-free.dev',
    '*.ngrok-free.app',
    '*.ngrok.app',
    '*.ngrok.io',
    '*.lhr.life',
    '*.pinggy.link',
    '*.pinggy.io'
  ]
};

export default withNextIntl(nextConfig);
