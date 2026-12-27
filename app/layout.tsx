import type { Metadata, Viewport } from "next";
import MapStage from "@/components/MapStage";
import "./globals.css";

export const metadata: Metadata = {
  title: "Songs Away",
  description: "Meet in the middle, with music all the way.",
  appleWebApp: { capable: true, title: "Songs Away", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#151517" },
  ],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/maplibre/maplibre-gl.css" />
      </head>
      <body>
        <MapStage>{children}</MapStage>
      </body>
    </html>
  );
}
