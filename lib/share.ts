"use client";
import { getPrefs, getShare, post, setPrefs, setShare, type Share } from "./client";
import type { SharedTrip, Song } from "./types";

const plain = ({ title, artist, seconds }: Song) => ({ title, artist, seconds });

/** Three songs that could end the trip without changing when you arrive. */
function finalSongs(plan: Song[], pool: Song[]): Song[] {
  const last = plan[plan.length - 1],
    used = new Set(plan.map((s) => s.id));
  if (!last || plan.length < 2) return [];
  return pool
    .filter((s) => !used.has(s.id))
    .map((s) => ({ s, gap: Math.abs(s.seconds - last.seconds) }))
    .filter((o) => o.gap <= 60)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, 3)
    .map((o) => o.s);
}

type Now = { songs: Song[]; tripSeconds: number; elapsedSeconds: number; first?: number };

export async function startShare(
  name: string,
  now: Now & { pool: Song[]; delayMinutes?: number },
): Promise<string> {
  // You already ordered ahead on this trip, so friends follow the same trip.
  const old = getShare();
  if (old && !now.delayMinutes) {
    const options = finalSongs(now.songs, now.pool);
    try {
      await post("/api/share/live", {
        action: "sync",
        id: old.id,
        key: old.key,
        name,
        showSongs: getPrefs().showSongs,
        first: now.first ?? 0,
        songs: now.songs.map(plain),
        options: options.map(plain),
        tripSeconds: now.tripSeconds,
        elapsedSeconds: now.elapsedSeconds,
      });
      setPrefs({ name: name.trim() });
      setShare({ ...old, options });
      return `${location.origin}/t/${old.id}`;
    } catch {
      /* It expired, so make a new one. */
    }
  }
  const share = await create(name, now);
  setPrefs({ name: name.trim() });
  return `${location.origin}/t/${share.id}`;
}

async function create(
  name: string,
  now: Now & { pool: Song[]; delayMinutes?: number; waiting?: boolean },
): Promise<Share> {
  const options = finalSongs(now.songs, now.pool),
    showSongs = getPrefs().showSongs;
  const { id, key, code } = await post<{ id: string; key: string; code: string }>("/api/share", {
    name,
    showSongs,
    first: now.first ?? 0,
    songs: now.songs.map(plain),
    options: options.map(plain),
    tripSeconds: now.tripSeconds,
    elapsedSeconds: now.elapsedSeconds,
    delayMinutes: now.delayMinutes ?? 0,
    waiting: now.waiting,
  });
  const share = { id, key, code, options, seen: 0, picked: false };
  setShare(share);
  return share;
}

/** A code for a shop you order from. It only answers how many songs are left, and says "not left yet" until you start. */
export async function shopCode(songs: Song[], pool: Song[], tripSeconds: number): Promise<string> {
  const old = getShare();
  return (
    old?.code ??
    (
      await create(getPrefs().name.trim() || "Your friend", {
        songs,
        pool,
        tripSeconds,
        elapsedSeconds: 0,
        waiting: true,
      })
    ).code!
  );
}

/** Send where you are in the playlist, and hear back what friends did. Never sends a place. */
export const syncShare = (
  share: Share,
  now: Now & { arrived?: boolean; ended?: boolean; answer?: "longer" | "same" },
) =>
  post<Pick<SharedTrip, "pick" | "reactions" | "late">>("/api/share/live", {
    action: "sync",
    id: share.id,
    key: share.key,
    showSongs: getPrefs().showSongs,
    first: now.first ?? 0,
    songs: now.songs.map(plain),
    tripSeconds: Math.max(1, now.tripSeconds),
    elapsedSeconds: now.elapsedSeconds,
    arrived: !!now.arrived,
    ended: !!now.ended,
    answer: now.answer,
  });

/** Put a friend's song at the end, unless the last song has already begun. */
export function endWith(songs: Song[], index: number, song: Song): Song[] {
  return songs.length - 1 > index ? [...songs.slice(0, -1).filter((s) => s.id !== song.id), song] : songs;
}
