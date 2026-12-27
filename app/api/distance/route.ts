import { songsFor } from "@/lib/meet";
import { findPlaces, readNear, tripRoute } from "@/lib/ors";
import { handler, UserError } from "@/lib/server";

const TYPICAL = 210;

/** Public: how long it takes to get between two named places. Other websites' agents can ask this too. */
export const POST = handler("distance", 10, async ({ from, to, mode, near }) => {
  const find = async (value: unknown, by?: { lat: number; lon: number }) => {
    const name = typeof value === "string" ? value.trim().slice(0, 100) : "",
      place = name.length > 1 ? (await findPlaces(name, by))[0] : null;
    if (!place) throw new UserError(`We couldn't find ${name || "one of those places"}.`);
    return place;
  };
  // Look for the second place near the first.
  const a = await find(from, readNear(near)),
    b = await find(to, a),
    route = await tripRoute(a, b, mode === "drive" ? "car" : "walk");
  return {
    from: a.label,
    to: b.label,
    songs: songsFor(route.seconds, TYPICAL),
    minutes: Math.max(1, Math.round(route.seconds / 60)),
    km: Math.round(route.metres / 100) / 10,
    note: "Songs assume a typical song of 3 minutes 30 seconds.",
  };
});
