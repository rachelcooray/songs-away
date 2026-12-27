import type { Place } from "./types";

/** A short hand-picked list for now. Positions are approximate. */
export const LANDMARKS: Place[] = [
  { label: "Colombo Fort Railway Station", lat: 6.9337, lon: 79.85 },
  { label: "Old Dutch Hospital", lat: 6.9335, lon: 79.8432 },
  { label: "Red Mosque", lat: 6.9385, lon: 79.8521 },
  { label: "One Galle Face", lat: 6.9276, lon: 79.8449 },
  { label: "Galle Face Green", lat: 6.9245, lon: 79.8445 },
  { label: "Lotus Tower", lat: 6.9271, lon: 79.8583 },
  { label: "Gangaramaya Temple", lat: 6.9167, lon: 79.8563 },
  { label: "Colombo National Museum", lat: 6.9101, lon: 79.8609 },
  { label: "Viharamahadevi Park", lat: 6.9137, lon: 79.8612 },
  { label: "Independence Square", lat: 6.9045, lon: 79.8676 },
];

type Spot = { lat: number; lon: number };

export function inside(p: Spot, ring: Spot[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lon < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon
    )
      hit = !hit;
  }
  return hit;
}

/** How many songs away a spot is, or null if it is beyond the last ring. */
export function songsAway(p: Spot, rings: Spot[][][]) {
  const i = rings.findIndex((parts) => parts.some((ring) => inside(p, ring)));
  return i < 0 ? null : i + 1;
}
