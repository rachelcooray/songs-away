import { progress } from "@/lib/progress";
import { handler, UserError } from "@/lib/server";
import { firstName, forFriend, REACTIONS, readSongs, readTiming } from "@/lib/share-server";
import { findByCode, findTrip, updateTrip } from "@/lib/store";

const gone = () => new UserError("This link has ended.", 404);

export const POST = handler("live", 240, async (body) => {
  const id = String(body.id ?? "");
  if (body.action === "look") {
    const trip = await findTrip(id);
    if (!trip) throw gone();
    return forFriend(trip);
  }
  // For shops you order from: how long you'll be. No name, songs, route or place.
  if (body.action === "left") {
    const trip = await findByCode(String(body.code ?? ""));
    if (!trip) throw gone();
    if (trip.ended) return { state: "ended", minutes: 0 };
    const total = { minutes: Math.max(1, Math.round(trip.tripSeconds / 60)) };
    if (trip.started === false) return { state: "not_left", ...total };
    const now = progress(trip, Date.now());
    if (trip.arrived || now.state === "arrived") return { state: "arrived", minutes: 0 };
    return {
      state: now.state === "waiting" ? "not_left" : "moving",
      minutes: Math.max(1, Math.round((trip.startAt + trip.tripSeconds * 1000 - Date.now()) / 60_000)),
    };
  }
  const by = firstName(body.by) || "Your friend";
  const result = await updateTrip(id, (trip) => {
    const over = trip.arrived || trip.ended;
    if (body.action === "react") {
      if (!REACTIONS.includes(String(body.emoji))) throw new UserError("Choose one of the reactions.");
      if (over || trip.reactions.length >= 100)
        throw new UserError("This trip isn't taking any more reactions.");
      trip.reactions.push({ emoji: String(body.emoji), by });
      return forFriend(trip);
    }
    if (body.action === "pick") {
      const index = Number(body.index),
        now = progress(trip, Date.now());
      if (!trip.options[index]) throw new UserError("Choose one of the songs.");
      if (trip.pick) throw new UserError("Someone already picked the final song.");
      if (over || now.state === "arrived" || now.songsAway < 2)
        throw new UserError("Too late, the final song is already playing.");
      trip.pick = { index, by };
      return forFriend(trip);
    }
    if (body.action === "late") {
      const minutes = Number(body.minutes);
      if (![5, 10].includes(minutes)) throw new UserError("Choose 5 or 10 minutes.");
      if (over || trip.late)
        throw new UserError(over ? "They've already arrived." : `${trip.name} already knows.`);
      trip.late = { minutes, by };
      return forFriend(trip);
    }
    // Everything below is the traveller's own app.
    if (body.key !== trip.key) throw new UserError("That trip isn't yours to change.", 403);
    if (body.action === "sync" && !over) {
      const songs = readSongs(body.songs, 60);
      if (songs.length)
        Object.assign(
          trip,
          {
            songs,
            first: Math.max(0, Math.round(Number(body.first) || 0)),
            showSongs: body.showSongs !== false,
          },
          readTiming(body.tripSeconds, body.elapsedSeconds),
        );
      trip.started = true;
      if (Array.isArray(body.options) && !trip.pick) trip.options = readSongs(body.options, 3);
      if (firstName(body.name)) trip.name = firstName(body.name);
      if (trip.late && !trip.late.answer && (body.answer === "longer" || body.answer === "same"))
        trip.late.answer = body.answer;
      trip.arrived = body.arrived === true;
      trip.ended = body.ended === true;
      // Leave time to see the ending, then the link stops working.
      if (trip.arrived || trip.ended) trip.expiresAt = Date.now() + 15 * 60_000;
    }
    return { pick: trip.pick, reactions: trip.reactions, late: trip.late };
  });
  if (!result) throw gone();
  return result;
});
