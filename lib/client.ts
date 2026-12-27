"use client";
import { useEffect, useState } from "react";
import type { Mode, Place, Route, Song } from "./types";

export const COLOURS = ["#5856d6", "#d9730d", "#2b8a57", "#c93b72", "#2a7f9e", "#8a6d3b"];
export const colour = (i: number) => COLOURS[i % COLOURS.length];
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Whole minutes, and never "0 min". */
export const minutesText = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;
export const songsText = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

export type Trip = { from: Place; to: Place; route: Route; mode?: Mode };
export type Prefs = {
  artists: string[];
  skipped: string[];
  name: string;
  apple: boolean;
  /** Names and lengths by your artists, without sound. */
  silent: boolean;
  /** Friends can see what is playing. */
  showSongs: boolean;
  /** Seen the welcome screens. */
  welcomed: boolean;
  /** Small picture, kept on this device. */
  photo: string;
  voice: boolean;
  app: "spotify" | "apple" | "youtube" | "";
};

export const noPrefs: Prefs = {
  artists: [],
  skipped: [],
  name: "",
  apple: false,
  silent: false,
  showSongs: true,
  welcomed: false,
  photo: "",
  voice: false,
  app: "",
};

function read<T>(store: "localStorage" | "sessionStorage", key: string, fallback: T): T {
  try {
    const raw = window[store].getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(store: "localStorage" | "sessionStorage", key: string, value: unknown) {
  try {
    window[store].setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: carry on without saving */
  }
}

// Choices stay on this device. The trip itself is forgotten when the tab closes.
export const getPrefs = (): Prefs => ({ ...noPrefs, ...read("localStorage", "songsaway", {}) });
export const setPrefs = (change: Partial<Prefs>) =>
  write("localStorage", "songsaway", { ...getPrefs(), ...change });
export const getTrip = () => read<Trip | null>("sessionStorage", "trip", null);
export const setTrip = (trip: Trip) => {
  write("sessionStorage", "trip", trip);
  setPlan(null);
  setStart(null);
  setLocked([]);
  setRemoved([]);
  setShare(null);
};

export const getPlan = () => read<Song[] | null>("sessionStorage", "plan", null);
export const setPlan = (plan: Song[] | null) => write("sessionStorage", "plan", plan);

export const getLocked = () => read<string[]>("sessionStorage", "locked", []);
export const setLocked = (ids: string[]) => write("sessionStorage", "locked", ids);

/** Songs you deleted from this trip. */
export const getRemoved = () => read<string[]>("sessionStorage", "removed", []);
export const setRemoved = (ids: string[]) => write("sessionStorage", "removed", ids);

/** The link you sent for this trip. */
export type Share = {
  id: string;
  key: string;
  /** What a shop gets. */
  code?: string;
  options: Song[];
  seen: number;
  picked: boolean;
};

export const getShare = () => read<Share | null>("sessionStorage", "share", null);
export const setShare = (share: Share | null) => write("sessionStorage", "share", share);

/** Your side of a "Meet in the Middle" invite. */
export type MyMeet = { id: string; key: string; spot: Place };
export const getMeet = () => read<MyMeet | null>("sessionStorage", "meet", null);
export const setMeet = (meet: MyMeet | null) => write("sessionStorage", "meet", meet);

export type Past = { to: string; songs: number; when: number; place?: Place };
export const getPast = () => read<Past[]>("localStorage", "songsaway-trips", []);
export const addPast = (trip: Past) =>
  write("localStorage", "songsaway-trips", [trip, ...getPast()].slice(0, 20));

export function clearAll() {
  try {
    localStorage.removeItem("songsaway");
    localStorage.removeItem("songsaway-trips");
    sessionStorage.clear();
  } catch {
    /* nothing saved */
  }
}

/** When you pressed Start walking, or null. */
export const getStart = () => read<number | null>("sessionStorage", "start", null);
export const setStart = (at: number | null) => write("sessionStorage", "start", at);

export async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("You seem to be offline. Check your connection and try again.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

/** Current time, refreshed every few seconds. Null until the page is running in the browser. */
export function useNow(every = 5000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, every);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [every]);
  return now;
}
