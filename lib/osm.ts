import { UserError } from "./server";
import type { Place } from "./types";

// Places to go, from OpenStreetMap through the public Overpass service. Light use only: answers are kept for an hour.
export const KINDS = {
  coffee: '["amenity"="cafe"]',
  food: '["amenity"~"^(restaurant|fast_food)$"]',
  park: '["leisure"~"^(park|garden)$"]',
  sight: '["tourism"~"^(museum|gallery|attraction|viewpoint)$"]',
} as const;

export type Kind = keyof typeof KINDS;
export const isKind = (k: unknown): k is Kind => typeof k === "string" && Object.hasOwn(KINDS, k);
const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const cache = new Map<string, { places: Place[]; until: number }>();

const SAMPLE: Place[] = [
  ["Sample Café One", 6.9215, 79.8535],
  ["Sample Café Two", 6.919, 79.857],
  ["Sample Café Three", 6.9165, 79.86],
  ["Sample Café Four", 6.924, 79.85],
].map(([label, lat, lon]) => ({ label, lat, lon }) as Place);

export async function placesNear(
  kind: Kind,
  at: { lat: number; lon: number },
  radius: number,
): Promise<Place[]> {
  if (process.env.SAMPLE_PLACES === "1") return SAMPLE;
  const [lat, lon, r] = [at.lat.toFixed(3), at.lon.toFixed(3), Math.round(radius / 100) * 100],
    key = `${kind}|${lat}|${lon}|${r}`;
  const saved = cache.get(key);
  if (saved && saved.until > Date.now()) return saved.places;
  const query = `[out:json][timeout:12];nwr${KINDS[kind]}["name"](around:${r},${lat},${lon});out center 80;`;
  for (const server of SERVERS) {
    try {
      const res = await fetch(server, {
        method: "POST",
        body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": "SongsAway/0.1 (prototype)" },
        signal: AbortSignal.timeout(14_000),
      });
      if (!res.ok) continue;
      const seen = new Set<string>(),
        places = (
          (await res.json()).elements as {
            lat?: number;
            lon?: number;
            center?: { lat: number; lon: number };
            tags: Record<string, string>;
          }[]
        ).flatMap((e) => {
          const name = e.tags["name:en"] ?? e.tags.name,
            spot = e.center ?? { lat: e.lat!, lon: e.lon! };
          return !name || seen.has(name) || !seen.add(name) ? [] : [{ label: name, ...spot }];
        });
      if (cache.size > 500) cache.clear();
      cache.set(key, { places, until: Date.now() + 3_600_000 });
      return places;
    } catch {
      /* try the next server */
    }
  }
  throw new UserError("We couldn't look up places just now. Try again in a minute.", 502);
}
