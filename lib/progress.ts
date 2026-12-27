import type { SharedTrip } from "./types";

export type Progress =
  | { state: "waiting"; songsAway: number; minutes: number }
  | { state: "moving"; songsAway: number; current: number }
  | { state: "arrived" };

/** Work out where someone is from the clock alone, so it is right even after a phone has slept. */
export function progress(trip: Pick<SharedTrip, "songs" | "startAt" | "tripSeconds">, now: number): Progress {
  return progressAt(trip, (now - trip.startAt) / 1000);
}

export function progressAt(trip: Pick<SharedTrip, "songs" | "tripSeconds">, elapsed: number): Progress {
  const count = trip.songs.length;
  if (elapsed < 0) return { state: "waiting", songsAway: count, minutes: Math.ceil(-elapsed / 60) };
  if (elapsed >= trip.tripSeconds) return { state: "arrived" };
  let end = 0;
  for (let i = 0; i < count; i++) {
    end += trip.songs[i].seconds;
    if (elapsed < end) return { state: "moving", songsAway: count - i, current: i };
  }
  return { state: "moving", songsAway: 1, current: count - 1 };
}
