import type { RoutePoint, Step } from "./types";
import { metres, nearest } from "./geo.ts";
import { pointAt } from "./split.ts";

/** Metres along the route between two times. */
export function metresBetweenTimes(points: RoutePoint[], from: number, to: number) {
  if (to <= from) return 0;
  const path = [pointAt(points, from), ...points.filter((p) => p.t > from && p.t < to), pointAt(points, to)];
  return path.reduce((sum, p, i) => (i ? sum + metres(path[i - 1], p) : 0), 0);
}

/** The next turn still ahead of you, with how far away it is. */
export function nextTurn(points: RoutePoint[], steps: Step[], elapsed: number) {
  const step = steps.find((s) => s.t > elapsed);
  return step ? { ...step, metres: metresBetweenTimes(points, elapsed, step.t) } : null;
}

/** Which song will be playing at this moment. */
export function songAt(songs: { seconds: number }[], t: number) {
  let end = 0;
  for (let i = 0; i < songs.length; i++) if (t < (end += songs[i].seconds)) return i;
  return songs.length - 1;
}

/**
 * Turn a real position into a time on the route, or null if you're not on it.
 * `around` is where you were a moment ago. On a loop, where the end is also the start, it keeps you on the right part.
 */
export function matchPosition(
  points: RoutePoint[],
  here: { lat: number; lon: number },
  within = 60,
  around?: number,
) {
  let best: number | null = null,
    cost = Infinity;
  for (let i = 1; i < points.length; i++) {
    const t = nearest([points[i - 1], points[i]], here),
      away = metres(here, pointAt(points, t));
    const price = away + (around === undefined ? 0 : Math.abs(t - around) * 0.1);
    if (away <= within && price < cost) {
      best = t;
      cost = price;
    }
  }
  return best;
}

/** Work out turns from the shape of the line, for routes that come without directions. */
export function turnsFrom(points: RoutePoint[]): Step[] {
  const steps: Step[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const k = Math.cos((points[i].lat * Math.PI) / 180);
    const way = (a: RoutePoint, b: RoutePoint) => Math.atan2((b.lon - a.lon) * k, b.lat - a.lat);
    const bend =
      ((((way(points[i], points[i + 1]) - way(points[i - 1], points[i])) * 180) / Math.PI + 540) % 360) - 180;
    if (Math.abs(bend) > 35) steps.push({ t: points[i].t, text: bend > 0 ? "Turn right" : "Turn left" });
  }
  return steps;
}

export const roundMetres = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
