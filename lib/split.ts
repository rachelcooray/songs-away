import type { RoutePoint } from "./types";

export function pointAt(points: RoutePoint[], t: number): RoutePoint {
  if (t <= points[0].t) return points[0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (t <= b.t) {
      const f = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
      return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, t };
    }
  }
  return points[points.length - 1];
}

export type Stretch = { points: RoutePoint[]; middle: RoutePoint };

/** Cut the route into one stretch per song, by time. The last song always runs to the end. */
export function splitRoute(points: RoutePoint[], songSeconds: number[]): Stretch[] {
  if (points.length < 2) return [];
  const end = points[points.length - 1].t;
  const out: Stretch[] = [];
  let from = 0;
  songSeconds.forEach((seconds, i) => {
    if (from >= end) return;
    const to = i === songSeconds.length - 1 ? end : Math.min(end, from + seconds);
    out.push({
      points: [pointAt(points, from), ...points.filter((p) => p.t > from && p.t < to), pointAt(points, to)],
      middle: pointAt(points, (from + to) / 2),
    });
    from = to;
  });
  return out;
}
