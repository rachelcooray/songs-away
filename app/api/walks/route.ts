import { readNear, walkTimes } from "@/lib/ors";
import { handler, UserError } from "@/lib/server";

/** Walking seconds from one spot to a few places. Nothing is stored. */
export const POST = handler("walks", 30, async ({ from, places }) => {
  const at = readNear(from),
    to = Array.isArray(places) ? places.map(readNear) : [];
  if (!at || !to.length || to.length > 12 || to.some((p) => !p))
    throw new UserError("We need a starting point.");
  const { times, source } = await walkTimes([at], to as { lat: number; lon: number }[]);
  return { seconds: times[0], estimate: source === "estimate" };
});
