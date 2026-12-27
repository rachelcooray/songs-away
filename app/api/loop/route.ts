import { loopRoute } from "@/lib/ors";
import { handler, UserError } from "@/lib/server";

export const POST = handler("loop", 15, async ({ from, seconds }) => {
  const p = from as { lat?: unknown; lon?: unknown } | null,
    at = { label: "", lat: Number(p?.lat), lon: Number(p?.lon) },
    length = Number(seconds);
  if (!p || !(Math.abs(at.lat) <= 90) || !(Math.abs(at.lon) <= 180))
    throw new UserError("We need a starting point.");
  if (!(length >= 180 && length <= 10_800))
    throw new UserError("That loop is too short or too long. Try between 5 and 120 minutes.");
  return loopRoute(at, length);
});
