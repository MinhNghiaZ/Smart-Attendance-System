import type { NextConfig } from 'next';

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

export default nextConfig;
