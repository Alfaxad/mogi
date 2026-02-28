import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // Required: Next.js 16 defaults to Turbopack and errors if webpack config
  // exists without a turbopack config. Empty object silences this check.
  turbopack: {},
  // Phaser SSR exclusion: dynamic import() in PhaserGame.tsx is the primary
  // safety mechanism. Webpack externals provide a secondary safety net.
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      if (Array.isArray(config.externals)) {
        config.externals.push("phaser");
      }
    }
    return config;
  },
};

export default nextConfig;
