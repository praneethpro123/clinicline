import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep the repository clean: do not generate an AGENTS.md file on dev/build.
  agentRules: false,
};

export default nextConfig;
