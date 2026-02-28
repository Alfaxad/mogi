import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // Turbopack config (Next.js 16 default bundler)
  turbopack: {},
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Phaser uses browser-only APIs; exclude from SSR bundle
      config.externals = config.externals || [];
      if (Array.isArray(config.externals)) {
        config.externals.push("phaser");
      }
    }
    return config;
  },
};

export default nextConfig;
