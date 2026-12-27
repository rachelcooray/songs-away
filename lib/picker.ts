import type { Song } from "./types";

type Rng = () => number;
export const MAX_SONGS = 40;

export const totalSeconds = (songs: { seconds: number }[]) => songs.reduce((sum, s) => sum + s.seconds, 0);

const source = (s: Song) => s.from ?? s.artist;

const titleKey = (s: Song) => `${s.artist}|${s.title}`.toLowerCase();

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** Take `count` songs, always from the artist used least so far, so nobody takes over. */
function shareOut(songs: Song[], count: number, before: Song[], rng: Rng): Song[] {
  const groups = new Map<string, Song[]>();
  for (const s of shuffle(songs, rng)) groups.set(source(s), [...(groups.get(source(s)) ?? []), s]);
  const used = new Map<string, number>();
  for (const s of before) used.set(source(s), (used.get(source(s)) ?? 0) + 1);
  const plan: Song[] = [];
  while (plan.length < count) {
    const open = shuffle(
      [...groups.keys()].filter((k) => groups.get(k)!.length),
      rng,
    );
    if (!open.length) break;
    const next = open.reduce((a, b) => ((used.get(b) ?? 0) < (used.get(a) ?? 0) ? b : a));
    plan.push(groups.get(next)!.pop()!);
    used.set(next, (used.get(next) ?? 0) + 1);
  }
  return plan;
}

/** Swap songs in and out until the total is as close to the target as we can get. */
function improve(start: Song[], pool: Song[], target: number, goodEnough: number): Song[] {
  const plan = [...start];
  let gap = totalSeconds(plan) - target;
  while (Math.abs(gap) > goodEnough) {
    const used = new Set(plan.map((s) => s.id));
    let best = { gap, at: -1, song: null as Song | null };
    for (let i = 0; i < plan.length; i++) {
      for (const song of pool) {
        if (used.has(song.id) || source(song) !== source(plan[i])) continue;
        const next = gap - plan[i].seconds + song.seconds;
        if (Math.abs(next) < Math.abs(best.gap)) best = { gap: next, at: i, song };
      }
    }
    if (!best.song) break;
    plan[best.at] = best.song;
    gap = best.gap;
  }
  return plan;
}

/** Choose songs whose lengths add up to about `target` seconds. */
export function pickSongs(pool: Song[], target: number, rng: Rng = Math.random, before: Song[] = []): Song[] {
  const seen = new Set<string>();
  const songs = pool.filter((s) => s.seconds > 0 && !seen.has(titleKey(s)) && seen.add(titleKey(s)));
  if (!songs.length || target <= 0) return [];

  const guess = Math.round(target / median(songs.map((s) => s.seconds)));
  const limit = Math.min(songs.length, MAX_SONGS);
  const counts = [...new Set([guess, guess - 1, guess + 1].map((n) => Math.min(limit, Math.max(1, n))))];

  let best: Song[] = [];
  let bestGap = Infinity;
  for (const count of counts) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const plan = improve(shareOut(songs, count, before, rng), songs, target, 10);
      const gap = Math.abs(totalSeconds(plan) - target);
      if (gap < bestGap) [best, bestGap] = [plan, gap];
      if (bestGap <= 10) return best;
    }
    // Keep the natural number of songs if it's close, rather than chase a perfect fit with an unusually long one.
    if (count === counts[0] && bestGap <= 30) return best;
  }
  return best;
}

/** Replace one song with another that keeps the trip about the same length. */
export function swapSong(
  plan: Song[],
  index: number,
  pool: Song[],
  target: number,
  rng: Rng = Math.random,
): Song[] {
  const taken = new Set(plan.map(titleKey));
  const rest = totalSeconds(plan) - plan[index].seconds;
  const options = pool
    .filter((s) => !taken.has(titleKey(s)))
    .map((song) => ({
      song,
      cost:
        Math.abs(rest + song.seconds - target) +
        15 * plan.filter((p, i) => i !== index && source(p) === source(song)).length,
    }))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 5)
    .map((option) => option.song);
  if (!options.length) return plan;
  const next = [...plan];
  next[index] = options[Math.floor(rng() * options.length)];
  return next;
}

/** Drop a song and choose what comes after it again. Songs before it, and any you locked, stay. */
export function skipSong(
  plan: Song[],
  index: number,
  pool: Song[],
  target: number,
  rng: Rng = Math.random,
  locked: Set<string> = new Set(),
): Song[] {
  const held = plan.slice(index + 1).filter((s) => locked.has(s.id));
  const kept = plan.slice(0, index);
  const taken = new Set([...kept, ...held, plan[index]].map(titleKey));
  const room = target - totalSeconds(kept) - totalSeconds(held);
  const refill =
    held.length && room < 60
      ? []
      : pickSongs(
          pool.filter((s) => !taken.has(titleKey(s))),
          room,
          rng,
          [...kept, ...held],
        );
  return refill.length || kept.length || held.length ? [...kept, ...refill, ...held] : plan;
}

/** Take a song out and leave the others where they are. If that leaves a gap, fill it at the end. */
export function removeSong(
  plan: Song[],
  index: number,
  pool: Song[],
  target: number,
  rng: Rng = Math.random,
): Song[] {
  const rest = plan.filter((_, i) => i !== index),
    room = target - totalSeconds(rest),
    taken = new Set(plan.map(titleKey));
  return room < 90
    ? rest
    : [
        ...rest,
        ...pickSongs(
          pool.filter((s) => !taken.has(titleKey(s))),
          room,
          rng,
          rest,
        ),
      ];
}
