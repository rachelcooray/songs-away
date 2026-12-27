import { UserError } from "./server";
import type { FriendTrip, SharedSong, SharedTrip } from "./types";

export const DAY = 86_400_000;
export const REACTIONS = ["❤️", "👋", "🏃", "😂", "☕"];
export const firstName = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 30) : "");

export function readSongs(songs: unknown, most: number): SharedSong[] {
  if (!Array.isArray(songs) || songs.length > most) throw new UserError("Pick your songs first.");
  const list = songs.map((s) => ({
    title: String(s?.title ?? "").slice(0, 200),
    artist: String(s?.artist ?? "").slice(0, 200),
    seconds: Number(s?.seconds),
  }));
  if (list.some((s) => !s.title || !(s.seconds > 0 && s.seconds < 3600)))
    throw new UserError("One of those songs doesn't look right.");
  return list;
}

export function readTiming(tripSeconds: unknown, elapsedSeconds: unknown, delayMinutes: unknown = 0) {
  const seconds = Number(tripSeconds),
    elapsed = Number(elapsedSeconds ?? 0),
    delay = Number(delayMinutes ?? 0);
  if (
    !(seconds > 0 && seconds < DAY / 1000) ||
    !(delay >= 0 && delay <= 120) ||
    !(elapsed >= 0 && elapsed < DAY / 1000)
  )
    throw new UserError("That trip doesn't look right. Start again.");
  return { tripSeconds: seconds, startAt: Date.now() + delay * 60_000 - elapsed * 1000 };
}

/** Leaves out the traveller's key, and song names if they chose to hide them. */
export function forFriend(trip: SharedTrip): FriendTrip {
  const { name, songs, startAt, tripSeconds, showSongs, first, arrived, ended, options, pick, late } = trip;
  return {
    name,
    startAt,
    tripSeconds,
    showSongs,
    first,
    arrived,
    ended,
    options,
    pick,
    late,
    songs: showSongs ? songs : songs.map((s) => ({ title: "", artist: "", seconds: s.seconds })),
  };
}
