import type { Mode, Place, Route, RoutePoint, Step } from "./types";
import { turnsFrom } from "./navigate";
import { UserError } from "./server";

const BASE = "https://api.heigit.org";
const WALK_SPEED = 5 / 3.6; // metres per second
const CAR_SPEED = 22 / 3.6; // sample routes only

export function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

async function call(url: string, init: RequestInit, timeout: number) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  if (res.status === 401 || res.status === 403)
    throw new UserError(
      "openrouteservice didn't accept the key. Check ORS_API_KEY in .env.local, then restart the app.",
      502,
    );
  if (res.status === 429) throw new UserError("The map service has reached its limit. Try again later.", 503);
  return res;
}

const samplePlaces: Place[] = [
  { label: "Colombo Fort Railway Station", lat: 6.9337, lon: 79.85 },
  { label: "Galle Face Green", lat: 6.9245, lon: 79.8445 },
  { label: "Gangaramaya Temple", lat: 6.9167, lon: 79.8563 },
  { label: "Viharamahadevi Park", lat: 6.9137, lon: 79.8612 },
  { label: "Independence Square", lat: 6.9045, lon: 79.8676 },
];

type Near = { lat: number; lon: number };

export async function findPlaces(text: string, near?: Near): Promise<Place[]> {
  const key = process.env.ORS_API_KEY;
  if (!key)
    return samplePlaces.filter((p) =>
      p.label.toLowerCase().includes(text.split(",")[0].trim().toLowerCase()),
    );
  const query = new URLSearchParams({ api_key: key, text, size: "6" });
  const inColombo = /\b(colombo|sri lanka)\b/i.test(text),
    lat = !inColombo && near ? String(near.lat) : process.env.FOCUS_LAT || "6.9271",
    lon = !inColombo && near ? String(near.lon) : process.env.FOCUS_LON || "79.8612";
  if (lat && lon) {
    query.set("focus.point.lat", lat);
    query.set("focus.point.lon", lon);
  }
  const res = await call(
    `${BASE}/pelias/v1/autocomplete?${query}`,
    { headers: { Authorization: key } },
    8000,
  );
  if (!res.ok) throw new UserError("Place search isn't answering. Try again in a moment.", 502);
  const data = await res.json();
  // The map data often leaves the city out, so "Independence Square, Colombo" finds nothing but "Independence Square" does.
  const local = text.replace(/[,\s]+(sri lanka|colombo(\s+\d+)?)\s*$/i, "").trim();
  if (!data.features?.length && local.length > 1 && local !== text.trim()) return findPlaces(local);
  return (data.features ?? []).map(
    (f: { properties: { label: string }; geometry: { coordinates: number[] } }) => ({
      label: f.properties.label,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
    }),
  );
}

/** Where to search first, if a browser sent somewhere sensible. */
export function readNear(value: unknown): Near | undefined {
  const p = value as { lat?: unknown; lon?: unknown } | null | undefined,
    lat = Number(p?.lat),
    lon = Number(p?.lon);
  return p && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}

/** Give every point a time, sharing each step's seconds along its length. */
function timed(
  coords: number[][],
  steps: { duration: number; way_points: [number, number] }[],
): RoutePoint[] {
  const points = coords.map(([lon, lat]) => ({ lat, lon, t: 0 }));
  let clock = 0;
  for (const step of steps) {
    const [a, b] = step.way_points;
    let length = 0;
    for (let i = a + 1; i <= b; i++) length += metresBetween(points[i - 1], points[i]);
    let done = 0;
    for (let i = a + 1; i <= b; i++) {
      done += metresBetween(points[i - 1], points[i]);
      points[i].t = clock + (length ? (done / length) * step.duration : step.duration);
    }
    clock += step.duration;
  }
  return points;
}

function atWalkingPace(coords: number[][], pace = WALK_SPEED): RoutePoint[] {
  let t = 0;
  return coords.map(([lon, lat], i) => {
    if (i) t += metresBetween({ lat: coords[i - 1][1], lon: coords[i - 1][0] }, { lat, lon }) / pace;
    return { lat, lon, t };
  });
}

const finish = (
  points: RoutePoint[],
  metres: number,
  source: Route["source"],
  steps: Step[] = turnsFrom(points),
): Route => ({
  points,
  steps,
  metres: Math.round(metres),
  seconds: Math.round(points[points.length - 1].t),
  source,
});

function sampleRoute(from: Place, to: Place, pace: number): Route {
  const at = (x: number, y: number) => [
    from.lon + (to.lon - from.lon) * x,
    from.lat + (to.lat - from.lat) * y,
  ];
  const points = atWalkingPace(
    [
      at(0, 0),
      at(0, 0.18),
      at(0.35, 0.22),
      at(0.38, 0.5),
      at(0.7, 0.55),
      at(0.74, 0.85),
      at(1, 0.9),
      at(1, 1),
    ],
    pace,
  );
  return finish(points, points[points.length - 1].t * pace, "sample");
}

async function directions(profile: string, from: Place, to: Place, key: string, timeout: number) {
  const res = await call(
    `${BASE}/openrouteservice/v2/directions/${profile}/geojson`,
    {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        coordinates: [
          [from.lon, from.lat],
          [to.lon, to.lat],
        ],
      }),
    },
    timeout,
  );
  if (res.status === 404) throw new UserError("We couldn't find a route between those two places.");
  if (!res.ok) throw new Error(`directions ${profile} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).features[0];
}

export async function tripRoute(from: Place, to: Place, mode: Mode): Promise<Route> {
  const car = mode === "car";
  const direct = metresBetween(from, to);
  if (direct < 50)
    throw new UserError("Those two places are almost the same spot. Pick somewhere further away.");
  if (car && direct > 150_000) throw new UserError("That's a very long drive. Pick somewhere within 150 km.");
  if (!car && direct > 25_000) throw new UserError("That's too far to walk. Pick somewhere within 25 km.");
  const key = process.env.ORS_API_KEY;
  if (!key) return sampleRoute(from, to, car ? CAR_SPEED : WALK_SPEED);
  try {
    const f = await directions(car ? "driving-car" : "foot-walking", from, to, key, 10_000);
    const raw: { duration: number; way_points: [number, number]; instruction: string }[] =
      f.properties.segments.flatMap((s: { steps: never[] }) => s.steps);
    const points = timed(f.geometry.coordinates, raw);
    // The first instruction is "Head north" and the last is "Arrive", so neither is a turn.
    const steps = raw.slice(1, -1).map((s) => ({ t: points[s.way_points[0]].t, text: s.instruction }));
    return finish(points, f.properties.summary.distance, "live", steps);
  } catch (error) {
    if (error instanceof UserError) throw error;
    if (car) {
      console.error("Driving route failed:", error);
      throw new UserError("The route service isn't answering. Try again in a few minutes.", 502);
    }
    // Walking routes have gone down before while cycling ones kept working, so borrow that path at walking pace.
    console.warn("Walking route failed, using the cycling path:", error);
    try {
      const f = await directions("cycling-regular", from, to, key, 10_000);
      return finish(atWalkingPace(f.geometry.coordinates), f.properties.summary.distance, "fallback");
    } catch (second) {
      if (second instanceof UserError) throw second;
      console.error("Cycling route failed too:", second);
      throw new UserError("The route service isn't answering. Try again in a few minutes.", 502);
    }
  }
}

/** A walk to the same place that takes about this many seconds more, by going around through a side point. */
export async function longerRoute(from: Place, to: Place, extra: number): Promise<Route> {
  const direct = await tripRoute(from, to, "walk"),
    target = direct.seconds + extra,
    key = process.env.ORS_API_KEY;
  const north = 111320,
    east = north * Math.cos((from.lat * Math.PI) / 180),
    dx = (to.lon - from.lon) * east,
    dy = (to.lat - from.lat) * north,
    gap = Math.hypot(dx, dy) || 1;
  const via = (out: number) => [
    (from.lon + to.lon) / 2 + ((-dy / gap) * out) / east,
    (from.lat + to.lat) / 2 + ((dx / gap) * out) / north,
  ];
  // Streets make a walk about a third longer than a straight line.
  const half = (target * WALK_SPEED) / 1.33 / 2,
    side = Math.sqrt(Math.max(80 ** 2, half ** 2 - (gap / 2) ** 2));
  if (!key) {
    const points = atWalkingPace([[from.lon, from.lat], via(side * 1.25), [to.lon, to.lat]]);
    return finish(points, points[points.length - 1].t * WALK_SPEED, "sample");
  }
  // Ask for a few at once, so one slow answer doesn't hold up the walk.
  const tried = await Promise.allSettled(
    [side, -side, side * 0.7, -side * 0.7].map(async (out) => {
      const res = await call(
        `${BASE}/openrouteservice/v2/directions/foot-walking/geojson`,
        {
          method: "POST",
          headers: { Authorization: key, "Content-Type": "application/json" },
          body: JSON.stringify({
            coordinates: [[from.lon, from.lat], via(out), [to.lon, to.lat]],
            radiuses: [400, 400, 400],
            continue_straight: true,
          }),
        },
        6_000,
      );
      if (!res.ok) throw new Error(`longer ${res.status}`);
      const f = (await res.json()).features[0];
      const raw: { duration: number; way_points: [number, number]; instruction: string }[] =
          f.properties.segments.flatMap((s: { steps: never[] }) => s.steps),
        points = timed(f.geometry.coordinates, raw);
      const steps = raw
        .slice(1, -1)
        .filter((s) => !/^(Arrive|Head)/.test(s.instruction))
        .map((s) => ({ t: points[s.way_points[0]].t, text: s.instruction }));
      return finish(points, f.properties.summary.distance, "live", steps);
    }),
  );
  const best = tried
    .flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
    .sort((a, b) => Math.abs(a.seconds - target) - Math.abs(b.seconds - target))[0];
  if (!best || best.seconds < direct.seconds + extra * 0.4)
    throw new UserError("We couldn't find a good longer way from here.", 502);
  return best;
}

/** A walk that ends where it began and lasts about this long. */
export async function loopRoute(from: Place, seconds: number): Promise<Route> {
  const key = process.env.ORS_API_KEY;
  if (!key) {
    const r = (seconds * WALK_SPEED) / 8,
      up = r / 111320,
      across = up / Math.cos((from.lat * Math.PI) / 180);
    const at = (x: number, y: number) => [from.lon + across * x, from.lat + up * y];
    const points = atWalkingPace([at(0, 0), at(0, 2), at(2, 2), at(2, 0), at(0, 0)]);
    return finish(points, seconds * WALK_SPEED, "sample");
  }
  let best: Route | null = null,
    length = seconds * WALK_SPEED,
    seed = 1;
  for (let tries = 0; tries < 6; tries++) {
    // Adjust the same loop twice, then try a different shape.
    if (tries % 3 === 0) {
      seed = 1 + Math.floor(Math.random() * 90);
      length = seconds * WALK_SPEED;
    }
    const res = await call(
      `${BASE}/openrouteservice/v2/directions/foot-walking/geojson`,
      {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          coordinates: [[from.lon, from.lat]],
          options: { round_trip: { length: Math.round(length), points: 4, seed } },
        }),
      },
      12_000,
    );
    if (!res.ok) {
      console.warn("loop", res.status, (await res.text()).slice(0, 200));
      continue;
    }
    const f = (await res.json()).features[0];
    const raw: { duration: number; way_points: [number, number]; instruction: string }[] =
        f.properties.segments.flatMap((s: { steps: never[] }) => s.steps),
      points = timed(f.geometry.coordinates, raw);
    const route = finish(
      points,
      f.properties.summary.distance,
      "live",
      raw.slice(1, -1).map((s) => ({ t: points[s.way_points[0]].t, text: s.instruction })),
    );
    if (!best || Math.abs(route.seconds - seconds) < Math.abs(best.seconds - seconds)) best = route;
    if (Math.abs(best.seconds - seconds) < seconds * 0.07) break;
    length *= Math.min(1.6, Math.max(0.6, seconds / route.seconds));
  }
  if (!best) throw new UserError("We couldn't find a loop from there. Try a different number of songs.", 502);
  return best;
}

export type Ring = { lat: number; lon: number }[][];

/** The area you can walk to within each number of seconds, smallest first. */
export async function reach(
  from: Place,
  seconds: number[],
): Promise<{ rings: Ring[]; source: "live" | "sample" }> {
  const key = process.env.ORS_API_KEY;
  if (!key) {
    const k = Math.cos((from.lat * Math.PI) / 180);
    // Streets are never straight, so count about 75% of the distance.
    const rings = seconds.map((s) => [
      Array.from({ length: 60 }, (_, i) => {
        const [angle, r] = [(i / 60) * 2 * Math.PI, (s * WALK_SPEED * 0.75) / 111320];
        return { lat: from.lat + Math.sin(angle) * r, lon: from.lon + (Math.cos(angle) * r) / k };
      }),
    ]);
    return { rings, source: "sample" };
  }
  const res = await call(
    `${BASE}/openrouteservice/v2/isochrones/foot-walking`,
    {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({ locations: [[from.lon, from.lat]], range: seconds, range_type: "time" }),
    },
    20_000,
  );
  if (!res.ok) {
    console.error("isochrones", res.status, (await res.text()).slice(0, 200));
    throw new UserError("We couldn't work out how far you can walk from there. Try again in a moment.", 502);
  }
  const areas = (
    (await res.json()).features as {
      properties: { value: number };
      geometry: { type: string; coordinates: number[][][] | number[][][][] };
    }[]
  ).sort((a, b) => a.properties.value - b.properties.value);
  return {
    source: "live",
    rings: areas.map(({ geometry: g }) =>
      (g.type === "MultiPolygon"
        ? (g.coordinates as number[][][][]).map((p) => p[0])
        : [(g.coordinates as number[][][])[0]]
      ).map((ring) => ring.map(([lon, lat]) => ({ lat, lon }))),
    ),
  };
}

type Spot = { lat: number; lon: number };

/** Walking seconds from each start to each end. Null where there's no way through. */
export async function walkTimes(
  from: Spot[],
  to: Spot[],
): Promise<{ times: (number | null)[][]; source: "live" | "estimate" }> {
  // Streets are never straight, so add about a third.
  const guess = () => ({
    source: "estimate" as const,
    times: from.map((a) => to.map((b) => Math.round((metresBetween(a, b) * 1.35) / WALK_SPEED))),
  });
  const key = process.env.ORS_API_KEY;
  if (!key) return guess();
  try {
    const res = await call(
      `${BASE}/openrouteservice/v2/matrix/foot-walking`,
      {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          locations: [...from, ...to].map((p) => [p.lon, p.lat]),
          sources: from.map((_, i) => i),
          destinations: to.map((_, i) => from.length + i),
          metrics: ["duration"],
        }),
      },
      10_000,
    );
    if (!res.ok) throw new Error(`matrix ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return { source: "live", times: (await res.json()).durations };
  } catch (error) {
    console.warn("Walking times failed, estimating:", error);
    return guess();
  }
}
