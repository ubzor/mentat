import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["10.93.0.89", "10.0.2.2", "localhost", "127.0.0.1"],
  serverExternalPackages: [
    "@libsql/client",
    "@libsql/linux-x64-gnu",
    "@libsql/linux-x64-musl",
  ],
};

export default nextConfig;
