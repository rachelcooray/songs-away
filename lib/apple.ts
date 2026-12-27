"use client";
import { getPrefs, post } from "./client";
import type { Song } from "./types";

export type Player = { id: string; at: number; on: boolean };
let library: Song[] | null = null;

/** Every song in the Music app's library on this Mac. */
export async function appleLibrary(): Promise<Song[]> {
  if (!library) {
    const { songs } = await post<{ songs: Song[] }>("/api/music", { action: "library" });
    library = songs.map((s) => ({
      id: `apple-${s.id}`,
      apple: s.id,
      title: s.title,
      artist: s.artist,
      from: s.artist,
      seconds: s.seconds,
      ready: s.ready,
    }));
  }
  return library;
}

export const forgetApple = () => {
  library = null;
};

// One at a time and in order, so a slow "play" can't land after the "pause" or "skip" that followed it.
let queue: Promise<unknown> = Promise.resolve();

export function apple(
  action: "play" | "resume" | "pause" | "seek" | "state",
  value: string | number = "",
): Promise<Player> {
  const next = queue.then(() => post<Player>("/api/music", { action, value }));
  queue = next.catch(() => {});
  return next;
}

/** Only the Mac running the app can reach its Music app. */
export const canConnect = () => ["localhost", "127.0.0.1"].includes(location.hostname);

/** Only songs downloaded in the Music app: yours by the artists you picked if they can fill the trip, otherwise all of them. */
export async function appleSongs(need: number): Promise<Song[]> {
  const ready = (await appleLibrary()).filter((s) => s.ready),
    names = getPrefs().artists.map((n) => n.toLowerCase());
  if (!ready.length)
    throw new Error("No downloaded songs yet. Download some in the Music app, then try again.");
  const mine = ready.flatMap((s) => {
    const by = names.find((n) => s.artist.toLowerCase().includes(n));
    return by ? [{ ...s, from: by }] : [];
  });
  return mine.length >= 5 && mine.reduce((sum, s) => sum + s.seconds, 0) >= need * 1.3 ? mine : ready;
}

/** Artists you have downloads from, most songs first. "A & B" counts as A when A is there too. */
export function readyArtists(songs: Song[]): string[] {
  const count = new Map<string, number>();
  for (const s of songs) if (s.ready) count.set(s.artist, (count.get(s.artist) ?? 0) + 1);
  const all = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
  return all
    .filter(
      (name) =>
        !all.some(
          (other) =>
            other !== name && other.length < name.length && name.toLowerCase().includes(other.toLowerCase()),
        ),
    )
    .slice(0, 30);
}
