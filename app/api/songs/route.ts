import { songsBy } from "@/lib/itunes";
import { handler, UserError } from "@/lib/server";

export const POST = handler("songs", 20, async ({ artists }) => {
  const names = Array.isArray(artists)
    ? artists
        .filter((a): a is string => typeof a === "string")
        .map((a) => a.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 5)
    : [];
  if (!names.length) throw new UserError("Pick at least one artist.");
  const lists = await Promise.all(names.map(songsBy));
  return { songs: lists.flat(), missing: names.filter((_, i) => !lists[i].length) };
});
