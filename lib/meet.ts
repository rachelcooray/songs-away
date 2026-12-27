import type { Place } from "./types";

export type Option = { place: Place; seconds: [number, number] };
export const songsFor = (seconds: number, songSeconds: number) =>
  Math.max(1, Math.round(seconds / songSeconds));

/** The fairest places first: similar walks for both people, then shorter walks. */
export function fairest(places: Place[], times: (number | null)[][], count = 3): Option[] {
  return places
    .flatMap((place, i) =>
      times[0][i] === null || times[1][i] === null
        ? []
        : [{ place, seconds: [Math.round(times[0][i]!), Math.round(times[1][i]!)] as [number, number] }],
    )
    .map((o) => ({ o, cost: Math.abs(o.seconds[0] - o.seconds[1]) + 0.25 * (o.seconds[0] + o.seconds[1]) }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, count)
    .map(({ o }) => o);
}

/** How long each person waits before leaving, so they arrive together. */
export const waits = ([a, b]: [number, number]): [number, number] => [Math.max(0, b - a), Math.max(0, a - b)];
