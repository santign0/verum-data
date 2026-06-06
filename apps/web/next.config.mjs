/** @type {import('next').NextConfig} */
const nextConfig = {
  // pdf-parse es CJS y lee archivos en runtime; @cashflow/mcp-server lee su
  // fixture (market-data.json) relativo a dist. Que Next no los bundlee, para
  // preservar las rutas a archivos en runtime.
  experimental: {
    serverComponentsExternalPackages: [
      "pdf-parse",
      "@cashflow/mcp-server",
      "@anthropic-ai/bedrock-sdk",
      "@anthropic-ai/sdk",
      "exceljs",
    ],
  },
};

export default nextConfig;
