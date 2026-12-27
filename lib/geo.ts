import type { RoutePoint } from "./types";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
type Spot = { lat: number; lon: number };

/** Metres between two spots that are close together. */
export function metres(a: Spot, b: Spot) {
  const r = Math.PI / 180;
  return 6371000 * Math.hypot((b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), (b.lat - a.lat) * r);
}

/** How far along the route is the spot closest to here? */
export function nearest(points: RoutePoint[], here: Spot) {
  const k = Math.cos((here.lat * Math.PI) / 180);
  let best = { d: Infinity, t: 0 };
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const [dx, dy] = [(b.lon - a.lon) * k, b.lat - a.lat];
    const [px, py] = [(here.lon - a.lon) * k, here.lat - a.lat];
    const f = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1));
    const d = Math.hypot(px - dx * f, py - dy * f);
    if (d < best.d) best = { d, t: a.t + (b.t - a.t) * f };
  }
  return best.t;
}
