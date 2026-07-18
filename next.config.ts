import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  turbopack: {
    resolveAlias: {
      '@mediapipe/pose': './lib/pose/mediapipe-pose-stub.ts',
    },
  },
};

export default nextConfig;
