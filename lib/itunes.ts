import type { Song } from "./types";
import { UserError } from "./server";

const DAY = 86_400_000;
const cache = new Map<string, { songs: Song[]; until: number }>();
const extras =
  /\b(live|remix|karaoke|instrumental|acoustic version|sped up|slowed|commentary|voice memo|intro|interlude|skit)\b/i;

/** "Song (feat. Someone) [Remastered]" and "Song" count as the same song. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .trim();

type Track = {
  kind?: string;
  trackId: number;
  trackName: string;
  artistName: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
};

function sample(artist: string): Song[] {
  let seed = [...artist].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: 25 }, (_, i) => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return {
      id: `${artist}-${i}`,
      title: `Sample song ${i + 1}`,
      artist,
      from: artist,
      seconds: 160 + ((seed >>> 8) % 120),
    };
  });
}

export async function songsBy(artist: string): Promise<Song[]> {
  if (process.env.SAMPLE_SONGS === "1") return sample(artist);
  const key = artist.toLowerCase();
  const saved = cache.get(key);
  if (saved && saved.until > Date.now()) return saved.songs;

  const query = new URLSearchParams({
    term: artist,
    media: "music",
    entity: "song",
    attribute: "artistTerm",
    limit: "100",
    country: process.env.ITUNES_COUNTRY || "US",
  });
  const res = await fetch(`https://itunes.apple.com/search?${query}`, {
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (res?.status === 403 || res?.status === 429)
    throw new UserError("Song search is busy. Wait a minute and try again.", 503);
  if (!res?.ok) throw new UserError("Song search isn't answering. Try again in a moment.", 502);

  const seen = new Set<string>();
  const songs = ((await res.json()).results as Track[])
    .filter((t) => t.kind === "song" && t.trackTimeMillis && t.artistName.toLowerCase().includes(key))
    .filter((t) => !extras.test(t.trackName) && t.trackTimeMillis! >= 60_000 && t.trackTimeMillis! <= 900_000)
    .filter((t) => !seen.has(plain(t.trackName)) && seen.add(plain(t.trackName)))
    .map((t) => ({
      id: String(t.trackId),
      title: t.trackName,
      artist: t.artistName,
      from: artist,
      seconds: Math.round(t.trackTimeMillis! / 1000),
      url: t.trackViewUrl,
    }));
  cache.set(key, { songs, until: Date.now() + DAY });
  return songs;
}
