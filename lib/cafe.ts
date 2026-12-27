import type { Place } from "./types";

/** The demo café's website. The address must match allowed_peers in public/agent-manifest.json. scripts/set-sites.mjs changes both. */
export const CAFE = { site: "http://127.0.0.1:3100", network: "tinleaf_cafe", name: "Tinleaf Café" };

/** Where the demo café is. It isn't on OpenStreetMap because it isn't real. */
export const CAFE_PLACE: Place = { label: "Tinleaf Café, Independence Square", lat: 6.9045, lon: 79.8676 };
export const isCafe = (name: string) => /tin\s*leaf/i.test(name);
