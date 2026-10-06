import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import path from 'path';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  // Required for Docker deployment: packages the server runtime into .next/standalone/
  // so the container doesn't need the full node_modules at runtime.
  output: 'standalone',
  outputFileTracingRoot: path.resolve(__dirname),
  turbopack: {
    root: path.resolve(__dirname),
  },
  experimental: {
    turbopackFileSystemCacheForDev: true,
    optimizePackageImports: [
      'react-icons',
      '@lottiefiles/dotlottie-react',
      'framer-motion',
    ],
  },
  allowedDevOrigins: [
    '192.168.1.40',
    '192.168.1.179',
    '10.60.244.101',
    '<DEV_TUNNEL>',
    '*.ngrok-free.dev',
    '*.ngrok-free.app',
    '*.ngrok.app',
    '*.ngrok.io',
    '*.lhr.life',
    '*.pinggy.link',
    '*.pinggy.io',
    '*.pinggy-free.link',
    '*.run.pinggy-free.link',
  ],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        // proxy to backend server — đọc từ env var để không bị lỗi khi đổi mạng LAN
        destination: `${process.env.BACKEND_URL || 'http://localhost:3001'}/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), geolocation=(self), microphone=()',
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
