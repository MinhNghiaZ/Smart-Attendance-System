import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  allowedDevOrigins: [
    '<DEV_TUNNEL>',
    '*.ngrok-free.dev',
    '*.lhr.life',
    '*.pinggy.link',
    '*.pinggy.io'
  ]
};

export default nextConfig;
