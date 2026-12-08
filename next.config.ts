import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // PDF text extraction and Web Push run in Node, not the browser bundle.
  serverExternalPackages: ["unpdf", "web-push"],
};

export default nextConfig;
