import type { NextConfig } from 'next';

process.env.NEXT_TELEMETRY_DISABLED = '1';

const nextConfig: NextConfig = {
  output: 'export',
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
