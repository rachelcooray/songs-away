"use client";
import { appleSongs } from "./apple";
import { builtIn } from "./builtin";
import { getPrefs, getRemoved, post } from "./client";
import { myMusic } from "./mymusic";
import type { Song } from "./types";

/** The songs a trip can use: your files, then Apple Music, then the built-in songs, unless you chose names only. */
export async function songsFor(need: number): Promise<{ songs: Song[]; missing: string[] }> {
  const { apple, artists, silent, skipped } = getPrefs(),
    no = new Set([...skipped, ...getRemoved()]);
  const found = myMusic().length
    ? { songs: myMusic(), missing: [] }
    : apple
      ? { songs: await appleSongs(need), missing: [] }
      : silent && artists.length
        ? await post<{ songs: Song[]; missing: string[] }>("/api/songs", { artists })
        : { songs: builtIn, missing: [] };
  const wanted = found.songs.filter((s) => !no.has(s.id));
  return { missing: found.missing, songs: wanted.length ? wanted : found.songs };
}
