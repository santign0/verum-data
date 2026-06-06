/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse es CJS y lee archivos en runtime: que Next no lo bundlee.
  experimental: {
    serverComponentsExternalPackages: ["pdf-parse"],
  },
};

export default nextConfig;
