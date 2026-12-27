import { test } from "node:test";
import assert from "node:assert/strict";
import { matchPosition, metresBetweenTimes, nextTurn, songAt, turnsFrom } from "../lib/navigate.ts";

// North for about 111 m, then east for about 111 m, at 1 m a second.
const L = [
  { lat: 0, lon: 0, t: 0 },
  { lat: 0.001, lon: 0, t: 111 },
  { lat: 0.001, lon: 0.001, t: 222 },
];

test("finds the turn, its side and how far away it is", () => {
  const steps = turnsFrom(L);
  assert.deepEqual(steps, [{ t: 111, text: "Turn right" }]);
  assert.ok(Math.abs(nextTurn(L, steps, 61)!.metres - 50) < 1);
  assert.equal(nextTurn(L, steps, 120), null);
  assert.equal(turnsFrom([...L].map((p) => ({ ...p, lon: -p.lon })))[0].text, "Turn left");
});

test("measures along the bend, not across it", () =>
  assert.ok(Math.abs(metresBetweenTimes(L, 0, 222) - 222) < 2));
test("your position becomes a time, unless you're off the route", () => {
  assert.ok(Math.abs(matchPosition(L, { lat: 0.0005, lon: 0.0001 })! - 55.5) < 1);
  assert.equal(matchPosition(L, { lat: 0.01, lon: 0.01 }), null);
});

test("knows which song a turn falls in", () => {
  const songs = [{ seconds: 100 }, { seconds: 100 }];
  assert.deepEqual(
    [0, 99, 100, 500].map((t) => songAt(songs, t)),
    [0, 0, 1, 1],
  );
});

test("a loop's end isn't mistaken for its start", () => {
  const loop = [
    [0, 0],
    [0.002, 0],
    [0.002, 0.002],
    [0, 0.002],
    [0, 0],
  ].map(([lat, lon], i) => ({ lat, lon, t: i * 200 }));
  assert.ok(matchPosition(loop, { lat: 0.0001, lon: 0 }, 60, 0)! < 50);
  assert.ok(matchPosition(loop, { lat: 0, lon: 0.0001 }, 60, 780)! > 750);
});
