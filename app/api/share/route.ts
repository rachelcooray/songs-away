import { handler, UserError } from "@/lib/server";
import { DAY, firstName, readSongs, readTiming } from "@/lib/share-server";
import { saveTrip, secret } from "@/lib/store";

// Only songs and timing are kept. Places never reach this route.
export const POST = handler(
  "share",
  10,
  async ({ name, songs, options, showSongs, first, tripSeconds, delayMinutes, elapsedSeconds, waiting }) => {
    const who = firstName(name);
    if (!who) throw new UserError("Add your first name so they know it's you.");
    const timing = readTiming(tripSeconds, elapsedSeconds, delayMinutes),
      list = readSongs(songs, 60),
      key = secret(),
      code = secret();
    if (!list.length) throw new UserError("Pick your songs first.");
    const id = await saveTrip({
      name: who,
      songs: list,
      ...timing,
      expiresAt: timing.startAt + DAY,
      key,
      showSongs: showSongs !== false,
      first: Math.max(0, Math.round(Number(first) || 0)),
      arrived: false,
      ended: false,
      options: readSongs(options ?? [], 3),
      pick: null,
      reactions: [],
      code,
      started: waiting !== true,
    });
    return { id, key, code };
  },
);
