import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSongs, removeSong, skipSong, swapSong, totalSeconds } from "../lib/picker.ts";
import { splitRoute } from "../lib/split.ts";
import { progress } from "../lib/progress.ts";
import { fairest, songsFor, waits } from "../lib/meet.ts";
import type { Song } from "../lib/types.ts";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const pool: Song[] = Array.from({ length: 90 }, (_, i) => ({
  id: String(i),
  title: `Song ${i}`,
  artist: `Artist ${i % 3}`,
  seconds: 150 + ((i * 37) % 150),
}));

const unique = (plan: Song[]) => new Set(plan.map((s) => s.id)).size === plan.length;

test("fits trips from 5 minutes to 2 hours within 30 seconds", () => {
  for (const minutes of [5, 8, 14, 23, 45, 60, 120])
    for (let seed = 1; seed <= 20; seed++) {
      const plan = pickSongs(pool, minutes * 60, rng(seed));
      assert.ok(unique(plan));
      assert.ok(
        Math.abs(totalSeconds(plan) - minutes * 60) <= 30,
        `${minutes} min gave ${totalSeconds(plan)}s`,
      );
    }
});

test("a very short trip still gets one song", () => assert.equal(pickSongs(pool, 40, rng(1)).length, 1));
test("no songs gives an empty plan", () => assert.deepEqual(pickSongs([], 600), []));
test("too few songs uses them all, without repeats", () => {
  const plan = pickSongs(pool.slice(0, 3), 3600, rng(1));
  assert.equal(plan.length, 3);
  assert.ok(unique(plan));
});

test("the same song on two albums is only used once", () => {
  const twice = [pool[0], { ...pool[0], id: "other-album" }];
  assert.equal(pickSongs(twice, 600, rng(1)).length, 1);
});

test("swap changes one song and keeps the fit", () => {
  const plan = pickSongs(pool, 840, rng(3));
  const next = swapSong(plan, 1, pool, 840, rng(4));
  assert.notEqual(next[1].id, plan[1].id);
  assert.deepEqual(
    next.filter((_, i) => i !== 1),
    plan.filter((_, i) => i !== 1),
  );
  assert.ok(unique(next) && Math.abs(totalSeconds(next) - 840) <= 30);
});

test("skip keeps earlier songs, drops the skipped one and refills", () => {
  const plan = pickSongs(pool, 840, rng(5));
  const next = skipSong(plan, 1, pool, 840, rng(6));
  assert.equal(next[0].id, plan[0].id);
  assert.ok(!next.some((s) => s.id === plan[1].id));
  assert.ok(unique(next) && Math.abs(totalSeconds(next) - 840) <= 30);
});

test("route is split by time, joins up and reaches the end", () => {
  const line = [
    { lat: 0, lon: 0, t: 0 },
    { lat: 0, lon: 1, t: 100 },
    { lat: 0, lon: 5, t: 200 },
  ];
  const parts = splitRoute(line, [100, 50, 20]);
  assert.equal(parts.length, 3);
  assert.equal(parts[0].points.at(-1)!.lon, 1);
  assert.equal(parts[1].points.at(-1)!.lon, 3);
  assert.equal(parts[2].points.at(-1)!.lon, 5);
  assert.deepEqual(parts[1].points[0], parts[0].points.at(-1));
});

test("friend's page counts down from the clock", () => {
  const trip = {
    songs: [200, 225, 190, 220].map((seconds) => ({ title: "", artist: "", seconds })),
    startAt: 0,
    tripSeconds: 840,
  };
  assert.deepEqual(progress(trip, -61_000), { state: "waiting", songsAway: 4, minutes: 2 });
  assert.deepEqual(progress(trip, 0), { state: "moving", songsAway: 4, current: 0 });
  assert.deepEqual(progress(trip, 300_000), { state: "moving", songsAway: 3, current: 1 });
  assert.deepEqual(progress(trip, 837_000), { state: "moving", songsAway: 1, current: 3 });
  assert.deepEqual(progress(trip, 840_000), { state: "arrived" });
});

test("songs are shared evenly between artists, even when one has far more", () => {
  const uneven = Array.from({ length: 80 }, (_, i): Song => ({
    id: String(i),
    title: `Song ${i}`,
    artist: "x",
    from: i < 60 ? "A" : i < 70 ? "B" : "C",
    seconds: 170 + ((i * 53) % 110),
  }));
  for (let seed = 1; seed <= 30; seed++) {
    const plan = pickSongs(uneven, 1200, rng(seed));
    const counts = ["A", "B", "C"].map((a) => plan.filter((s) => s.from === a).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, counts.join());
    assert.ok(Math.abs(totalSeconds(plan) - 1200) <= 15);
  }
});

test("a 10 minute trip is 3 normal songs, not 2 with a long one", () => {
  const songs = Array.from({ length: 60 }, (_, i): Song => ({
    id: String(i),
    title: `Song ${i}`,
    artist: "x",
    from: "ABC"[i % 3],
    seconds: i % 20 === 0 ? 348 : 175 + ((i * 7) % 70),
  }));
  for (let seed = 1; seed <= 40; seed++) assert.equal(pickSongs(songs, 578, rng(seed)).length, 3);
});

test("locked songs survive a skip", () => {
  const plan = pickSongs(pool, 1500, rng(8)),
    last = plan.at(-1)!;
  const next = skipSong(plan, 0, pool, 1500, rng(9), new Set([last.id]));
  assert.equal(next.at(-1)!.id, last.id);
  assert.ok(!next.some((s) => s.id === plan[0].id) && Math.abs(totalSeconds(next) - 1500) <= 40);
});

test("deleting a song leaves the others alone and still fills the trip", () => {
  for (let seed = 1; seed <= 50; seed++) {
    const plan = pickSongs(pool, 1500, rng(seed)),
      next = removeSong(plan, 2, pool, 1500, rng(seed));
    const rest = plan.filter((_, i) => i !== 2);
    assert.deepEqual(next.slice(0, rest.length), rest);
    assert.ok(!next.some((s) => s.id === plan[2].id) && unique(next));
    assert.ok(Math.abs(totalSeconds(next) - 1500) < 150);
  }
  assert.equal(removeSong(pool.slice(0, 1), 0, pool, 200).length, 1);
});

test("meeting places are fair first, then close, and skip dead ends", () => {
  const place = (label: string) => ({ label, lat: 0, lon: 0 });
  const found = fairest(
    [place("near me"), place("fair"), place("fair but far"), place("no way")],
    [
      [60, 700, 1500, 100],
      [1500, 660, 1500, null],
    ],
  );
  assert.deepEqual(
    found.map((o) => o.place.label),
    ["fair", "fair but far", "near me"],
  );
  assert.deepEqual(waits([720, 660]), [0, 60]);
  assert.equal(songsFor(30, 200), 1);
  assert.equal(songsFor(720, 180), 4);
});
