"use client";
import type { Song } from "./types";

// Files stay on this device. They're forgotten when the page reloads, because browsers don't keep access to them.
let mine: Song[] = [];
export const myMusic = () => mine;

const length = (url: string) =>
  new Promise<number>((done) => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => done(0);
    audio.src = url;
  });

/** Returns the names of any files that couldn't be read. */
export async function addMusic(files: File[]): Promise<string[]> {
  const bad: string[] = [];
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const seconds = Math.round(await length(url));
    if (!seconds) {
      URL.revokeObjectURL(url);
      bad.push(file.name);
      continue;
    }
    const name = file.name
      .replace(/\.[^.]+$/, "")
      .replace(/_/g, " ")
      .replace(/^\d+[\s.-]+/, "");
    const [artist, ...title] = name.split(" - ");
    const song = title.length ? { artist, title: title.join(" - ") } : { artist: "Your music", title: name };
    if (!mine.some((s) => s.title === song.title && s.artist === song.artist))
      mine = [...mine, { ...song, id: url, file: url, from: song.artist, seconds }];
  }
  return bad;
}
