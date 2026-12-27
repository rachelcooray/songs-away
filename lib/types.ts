export type Place = { label: string; lat: number; lon: number };
export type Song = {
  id: string;
  title: string;
  artist: string;
  seconds: number;
  url?: string;
  /** The artist you tapped. */
  from?: string;
  /** A file on this device, for songs we can play here. */
  file?: string;
  /** Its ID in the Music app on this Mac. */
  apple?: string;
  /** Downloaded in the Music app, so it plays without streaming. */
  ready?: boolean;
};

/** A point on the route and how many seconds into the trip you reach it. */
export type RoutePoint = { lat: number; lon: number; t: number };
export type Mode = "walk" | "car";

/** An instruction and how many seconds into the trip it comes. */
export type Step = { t: number; text: string };
export type Route = {
  steps?: Step[];
  points: RoutePoint[];
  seconds: number;
  metres: number;
  source: "live" | "fallback" | "sample";
};

export type SharedSong = { title: string; artist: string; seconds: number };
export type SharedTrip = {
  name: string;
  songs: SharedSong[];
  startAt: number;
  tripSeconds: number;
  expiresAt: number;
  /** Only the traveller has this, so only they can change the trip. */
  key: string;
  /** False hides song names from the friend. */
  showSongs: boolean;
  /** Songs already finished, so the colours match the traveller's map. */
  first: number;
  arrived: boolean;
  ended: boolean;
  /** Songs a friend can choose as the last one. */
  options: SharedSong[];
  pick: { index: number; by: string } | null;
  reactions: { emoji: string; by: string }[];
  /** The friend is running late, and what the traveller chose to do about it. */
  late?: {
    minutes: number;
    by: string;
    answer?: "longer" | "same";
  };
  /** A shop you order from gets this instead of your link. It only answers "how many minutes away?". */
  code?: string;
  /** False until you set off, so a shop doesn't start too early. */
  started?: boolean;
};

/** What a friend's browser gets. */
export type FriendTrip = Omit<SharedTrip, "key" | "reactions" | "expiresAt" | "code" | "started">;
