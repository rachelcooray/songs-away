"use client";
import type { Song } from "./types";

let el: HTMLAudioElement | null = null;

/** One audio player for the whole app. Safari only lets a page play sound from a tap, so the Start button wakes this one up. */
export const player = () => (el ??= new Audio());

export function wake(song?: Song) {
  if (!song?.file) return;
  const a = player();
  a.src = song.file;
  a.play().catch(() => {});
}
