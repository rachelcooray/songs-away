import { metresBetween, walkTimes } from "@/lib/ors";
import { isKind, placesNear } from "@/lib/osm";
import { handler, UserError } from "@/lib/server";

/** Places of one kind you can walk to in about this long, best match first. */
export const POST = handler("nearby", 20, async ({ from, kind, seconds, closest }) => {
  const p = from as { lat?: unknown; lon?: unknown } | null,
    at = { lat: Number(p?.lat), lon: Number(p?.lon) },
    limit = Number(seconds);
  if (!p || !(Math.abs(at.lat) <= 90) || !(Math.abs(at.lon) <= 180))
    throw new UserError("We need a starting point.");
  if (!isKind(kind)) throw new UserError("Choose coffee, food, a park or sights.");
  if (!(limit >= 60 && limit <= 7200)) throw new UserError("Choose between 1 and 120 minutes.");
  const places = await placesNear(kind, at, Math.min(4000, Math.max(300, limit * 1.2)));
  const near = places
    .map((place) => ({
      place,
      gap: Math.abs((metresBetween(at, place) * 1.35) / 1.39 - (closest === true ? 0 : limit * 0.9)),
    }))
    .sort((a, b) => a.gap - b.gap)
    .slice(0, 25)
    .map((x) => x.place);
  if (!near.length) return { places: [], estimate: false };
  const { times, source } = await walkTimes([at], near);
  return {
    estimate: source === "estimate",
    places: near
      .flatMap((place, i) =>
        times[0][i] === null || times[0][i]! > limit * 1.1 || times[0][i]! < 45
          ? []
          : [{ place, seconds: Math.round(times[0][i]!) }],
      )
      .sort((a, b) => (closest === true ? a.seconds - b.seconds : b.seconds - a.seconds))
      .slice(0, closest === true ? 6 : 5),
  };
});
