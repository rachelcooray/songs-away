import { findPlaces, readNear } from "@/lib/ors";
import { handler } from "@/lib/server";

export const POST = handler("places", 60, async ({ text, near }) => {
  const query = typeof text === "string" ? text.trim().slice(0, 100) : "";
  return { places: query.length < 2 ? [] : await findPlaces(query, readNear(near)) };
});
