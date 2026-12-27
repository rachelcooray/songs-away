import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Lets a phone on the same Wi-Fi open the development version at this computer's address.
const mine = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === "IPv4" && !n.internal)
  .map((n) => n!.address);
const config: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: mine,
  // The guide's page is also a complete agent site of its own, so its address can be given to anyone.
  async rewrites() {
    return [
      { source: "/demo", destination: "/demo/index.html" },
      {
        source: "/guide/:file(agent-manifest|songs_away\\.network|links|agent-mcp).json",
        destination: "/:file.json",
      },
      ...["runtime", "bridge", ".well-known"].map((d) => ({
        source: `/guide/${d}/:path*`,
        destination: `/${d}/:path*`,
      })),
      ...["site-actions", "travel-time", "time-left"].map((f) => ({
        source: `/guide/${f}.js`,
        destination: `/${f}.js`,
      })),
    ];
  },
  // The filming page needs the café running on the same computer, so it isn't part of the hosted app.
  async redirects() {
    return process.env.VERCEL ? [{ source: "/demo/:path*", destination: "/", permanent: false }] : [];
  },
  // Other agent websites read these files from their own pages, so they must be open to everyone.
  async headers() {
    const open = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    return [
      ...[
        "/agent-manifest.json",
        "/songs_away.network.json",
        "/links.json",
        "/agent-mcp.json",
        "/.well-known/nsdeploy.json",
        "/.well-known/nsdeploy-agent.json",
        "/guide/:file.json",
      ].map((source) => ({ source, headers: open })),
      {
        source: "/runtime/sandbox-worker.js",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'",
          },
        ],
      },
    ];
  },
};
export default config;
