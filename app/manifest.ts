import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Songs Away",
    short_name: "Songs Away",
    description: "Meet in the middle, with music all the way.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [
      { src: "/logo/songs-away-512.png", sizes: "512x512", type: "image/png" },
      { src: "/logo/songs-away-1024.png", sizes: "1024x1024", type: "image/png" },
    ],
  };
}
