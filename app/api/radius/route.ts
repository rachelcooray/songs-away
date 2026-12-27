import { reach } from "@/lib/ors";
import { handler, UserError } from "@/lib/server";

const MAX_RINGS = 6;

export const POST = handler("radius", 15, async ({ from, songSeconds }) => {
  const p = from as { lat?: unknown; lon?: unknown } | null;
  const [lat, lon, length] = [Number(p?.lat), Number(p?.lon), Math.round(Number(songSeconds))];
  if (!p || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180))
    throw new UserError("Pick a starting place from the list.");
  if (!(length >= 60 && length <= 900)) throw new UserError("Those songs are too short or too long to map.");
  return reach(
    { label: "", lat, lon },
    Array.from({ length: MAX_RINGS }, (_, i) => length * (i + 1)),
  );
});
