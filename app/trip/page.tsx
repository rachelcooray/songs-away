"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { useStage } from "@/components/MapStage";
import Sheet from "@/components/Sheet";
import SongRow from "@/components/SongRow";
import { appleLibrary, canConnect } from "@/lib/apple";
import {
  clock,
  colour,
  getLocked,
  getPlan,
  getPrefs,
  getRemoved,
  getTrip,
  post,
  setLocked,
  setPlan,
  setPrefs,
  setRemoved,
  setStart,
  setTrip,
  songsText,
  type Trip,
} from "@/lib/client";
import { songsFor } from "@/lib/songs";
import { wake } from "@/lib/audio";
import { CAFE_PLACE } from "@/lib/cafe";
import { startFrom } from "@/lib/guide";
import { roundMetres } from "@/lib/navigate";
import { pickSongs, removeSong, swapSong, totalSeconds } from "@/lib/picker";
import type { Mode, Route, Song } from "@/lib/types";

const PEEK = 470;

export default function TripPage() {
  const router = useRouter();
  const [trip, setTripState] = useState<Trip | null>(null);
  const [pool, setPool] = useState<Song[]>([]);
  const [plan, show] = useState<Song[]>([]);
  const [locked, setLockedState] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState<{ mode: Mode; route: Route } | null>(null);
  const [linking, setLinking] = useState(false);
  useStage(
    {
      from: trip?.from,
      to: trip?.to,
      points: trip?.route.points,
      songs: plan,
      selected: picked,
      onSelect: (i) => setPicked((p) => (p === i ? null : i)),
      bottom: PEEK,
    },
    [trip, plan, picked],
  );

  const save = (next: Song[]) => {
    show(next);
    setPlan(next);
    setPicked(null);
  };
  const load = useCallback(
    async (from?: Trip) => {
      const saved = from ?? getTrip();
      if (!saved) return router.replace("/");
      setTripState(saved);
      setStart(null);
      setError("");
      setLockedState(getLocked());
      try {
        const data = await songsFor(saved.route.seconds),
          songs = data.songs;
        setPool(songs);
        setMissing(data.missing);
        const kept = getPlan(),
          next = kept?.every((k) => songs.some((s) => s.id === k.id))
            ? kept
            : pickSongs(songs, saved.route.seconds);
        show(next);
        setPlan(next);
        if (!next.length) setError("We couldn't find any songs. Try another artist.");
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [router],
  );
  useEffect(() => {
    load();
  }, [load]);

  // Look up the other way of travelling too, so you can compare times and switch at once.
  const compared = useRef(false);
  useEffect(() => {
    if (!trip || compared.current) return;
    compared.current = true;
    const mode: Mode = trip.mode === "car" ? "walk" : "car";
    post<Route>("/api/route", { from: trip.from, to: trip.to, mode })
      .then((route) => setOther((o) => o ?? { mode, route }))
      .catch(() => {});
  }, [trip]);

  if (!trip) return <main />;
  const { route, to, mode = "walk" } = trip;
  const silent = plan.length > 0 && plan.every((s) => !s.file && !s.apple);
  async function connect() {
    setLinking(true);
    setError("");
    try {
      if ((await appleLibrary()).length) {
        setPrefs({ apple: true });
        setPlan(null);
        await load();
      } else setError("Your Music library has no songs yet. Add some in the Music app first.");
    } catch (e) {
      setError((e as Error).message);
    }
    setLinking(false);
  }
  const swap = (i: number) => {
    save(swapSong(plan, i, pool, route.seconds));
  };
  function remove(i: number) {
    const rest = pool.filter((s) => s.id !== plan[i].id);
    setRemoved([...getRemoved(), plan[i].id]);
    save(removeSong(plan, i, rest, route.seconds));
    setPool(rest);
  }
  function lock(id: string) {
    const next = locked.includes(id) ? locked.filter((x) => x !== id) : [...locked, id];
    setLocked(next);
    setLockedState(next);
  }
  function again() {
    const keep = plan.filter((s) => locked.includes(s.id));
    const room = route.seconds - totalSeconds(keep);
    save([
      ...keep,
      ...(keep.length && room < 60
        ? []
        : pickSongs(
            pool.filter((s) => !locked.includes(s.id)),
            room,
            Math.random,
            keep,
          )),
    ]);
  }
  async function travel(by: Mode) {
    if (by === mode || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = {
        ...trip!,
        mode: by,
        route:
          other?.mode === by
            ? other.route
            : await post<Route>("/api/route", { from: trip!.from, to, mode: by }),
      };
      setOther({ mode, route });
      setEditing(false);
      setTrip(next);
      await load(next);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  /** The guide asks the café, on a card you can refuse. */
  function coffee() {
    startFrom(trip!.from);
    try {
      sessionStorage.setItem("ask", `Have a flat white ready at ${to.label.split(",")[0]}`);
    } catch {
      /* private mode */
    }
    router.push("/guide");
  }
  const minutes = Math.max(1, Math.round(route.seconds / 60)),
    car = mode === "car";

  return (
    <main>
      <button
        type="button"
        className="round top-left"
        aria-label="Back to search"
        onClick={() => router.push("/")}
      >
        <Icon name="back" />
      </button>
      <button
        type="button"
        className="round top-right"
        aria-label="Send to a friend"
        disabled={!plan.length}
        onClick={() => router.push("/send")}
      >
        <Icon name="share" />
      </button>
      <Sheet
        label="Your songs"
        peek={PEEK}
        open={open}
        onOpen={setOpen}
        footer={
          <button
            type="button"
            className="button start"
            disabled={!plan.length || busy}
            onClick={() => {
              wake(plan[0]);
              router.push("/journey");
            }}
          >
            <Icon name="play" />
            {car ? "Start Drive" : "Start Walk"}
          </button>
        }
      >
        <div>
          <p className="muted">{to.label.split(",")[0]}</p>
          <h1>
            {minutes} min {car ? "drive" : "walk"}
          </h1>
          <p className="muted">
            {roundMetres(route.metres)}
            {plan.length ? `, about ${songsText(plan.length)}` : error ? "" : ", picking songs…"}
          </p>
        </div>
        <div className="segment" role="group" aria-label="How you're travelling">
          {(
            [
              ["car", "Drive"],
              ["walk", "Walk"],
            ] as const
          ).map(([id, name]) => {
            const r = id === mode ? route : other?.mode === id ? other.route : null;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                disabled={busy}
                onClick={() => travel(id)}
              >
                {name}
                {r && <small>{Math.max(1, Math.round(r.seconds / 60))} min</small>}
              </button>
            );
          })}
        </div>
        {plan.length > 0 && (
          <div className="bars" aria-hidden="true">
            {plan.map((s, i) => (
              <i
                key={s.id}
                style={{
                  flexGrow: s.seconds,
                  background: colour(i),
                  opacity: picked === null || picked === i ? 1 : 0.35,
                }}
              />
            ))}
          </div>
        )}
        {to.label === CAFE_PLACE.label && mode === "walk" && (
          <button type="button" className="button plain coffee" onClick={coffee}>
            Have a Coffee Ready
          </button>
        )}
        {error && (
          <p className="error" role="alert">
            {error}{" "}
            <button type="button" className="link" onClick={() => load()}>
              Try again
            </button>
          </p>
        )}
        {silent && (
          <p className="note">
            You won&apos;t hear these yet.{" "}
            {canConnect() ? (
              <button type="button" className="link" disabled={linking} onClick={connect}>
                {linking ? "Reading your library…" : "Connect Apple Music"}
              </button>
            ) : (
              <Link className="link" href="/artists">
                Add your own music
              </Link>
            )}
          </p>
        )}
        {plan.length > 0 && (
          <div className="list-head">
            <h2>Songs</h2>
            {editing ? (
              <button type="button" className="link" onClick={() => setEditing(false)}>
                Done
              </button>
            ) : (
              <>
                <button type="button" className="link" onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button type="button" className="plain-icon" aria-label="Suggest new songs" onClick={again}>
                  <Icon name="shuffle" />
                </button>
              </>
            )}
          </div>
        )}
        <ol className="playlist">
          {plan.map((song, i) => (
            <SongRow
              key={song.id}
              song={song}
              index={i}
              picked={picked === i}
              locked={locked.includes(song.id)}
              editing={editing}
              onPick={() => setPicked(picked === i ? null : i)}
              onEdit={() => setEditing(true)}
              onSwap={() => swap(i)}
              onDelete={() => remove(i)}
              onLock={() => lock(song.id)}
            />
          ))}
        </ol>
        {plan.length > 0 && route.seconds - totalSeconds(plan) > 120 && (
          <p className="note">
            These don&apos;t fill the whole trip.{" "}
            {plan[0].apple ? "Download more songs in the Music app." : "Add another artist for more songs."}
          </p>
        )}
        {missing.length > 0 && plan.length > 0 && (
          <p className="note">We couldn&apos;t find songs by {missing.join(", ")}.</p>
        )}
        {route.source === "sample" && (
          <p className="note">
            Sample route with made-up turns. <Link href="/setup">Add your key</Link> for real streets.
          </p>
        )}
        {route.source === "fallback" && (
          <p className="note">
            Walking directions are down, so this follows a cycling route at walking pace.
          </p>
        )}
        <Link className="link" href="/artists">
          Change music
        </Link>
      </Sheet>
    </main>
  );
}
