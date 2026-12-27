"use client";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import PlaceInput from "@/components/PlaceInput";
import RadiusMap from "@/components/RadiusMap";
import { clock, getPrefs, post, setTrip, songsText } from "@/lib/client";
import { LANDMARKS, songsAway } from "@/lib/nearby";
import type { Place, Route, Song } from "@/lib/types";
import "./radius.css";

const TYPICAL = 210;
type Reach = { rings: { lat: number; lon: number }[][][]; source: "live" | "sample" };

export default function Radius() {
  const router = useRouter();
  const [from, setFrom] = useState<Place | null>(LANDMARKS[0]);
  const [count, setCount] = useState(3);
  const [lengths, setLengths] = useState<{ name: string; seconds: number }[]>([]);
  const [artist, setArtist] = useState("");
  const [reach, setReach] = useState<Reach | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [retry, setRetry] = useState(0);

  // A typical song for each artist you picked: the middle one when sorted by length.
  useEffect(() => {
    const { artists } = getPrefs();
    if (!artists.length) return;
    post<{ songs: Song[] }>("/api/songs", { artists })
      .then(({ songs }) => {
        const found = artists.flatMap((name) => {
          const all = songs
            .filter((s) => s.from === name)
            .map((s) => s.seconds)
            .sort((a, b) => a - b);
          return all.length ? [{ name, seconds: all[all.length >> 1] }] : [];
        });
        setLengths(found);
        if (found[0]) setArtist(found[0].name);
      })
      .catch((e) => setError(e.message));
  }, []);

  const seconds = lengths.find((l) => l.name === artist)?.seconds ?? TYPICAL;
  useEffect(() => {
    if (!from) return;
    let stale = false;
    setError("");
    const timer = setTimeout(
      () =>
        post<Reach>("/api/radius", { from: { lat: from.lat, lon: from.lon }, songSeconds: seconds })
          .then((r) => {
            if (!stale) setReach(r);
          })
          .catch((e) => {
            if (!stale) setError(e.message);
          }),
      250,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [from, seconds, retry]);

  const near = useMemo(
    () =>
      !reach || !from
        ? []
        : LANDMARKS.filter((p) => Math.abs(p.lat - from.lat) + Math.abs(p.lon - from.lon) > 0.0004)
            .flatMap((place) => {
              const songs = songsAway(place, reach.rings);
              return songs ? [{ place, songs }] : [];
            })
            .sort((a, b) => a.songs - b.songs),
    [reach, from],
  );
  const shown = useMemo(() => near.filter((n) => n.songs <= count), [near, count]);

  async function walkTo(to: Place) {
    if (!from) return;
    setBusy(to.label);
    try {
      const route = await post<Route>("/api/route", { from, to });
      setTrip({ from, to, route, mode: "walk" });
      router.push("/trip");
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }

  return (
    <main className="page trip">
      <div className="top">
        <Link className="link" href="/">
          <Icon name="back" size={20} />
          Map
        </Link>
      </div>
      <div className="stack" style={{ gap: 4 }}>
        <h1>How far can {songsText(count)} take you?</h1>
        <p className="muted">
          About {Math.round((count * seconds) / 60)} min on foot
          {artist ? `, at ${clock(seconds)} for a typical ${artist} song` : ", using 3:30 songs"}.
        </p>
      </div>
      <RadiusMap
        from={from ?? LANDMARKS[0]}
        rings={reach?.rings ?? []}
        count={count}
        places={shown}
        onPick={walkTo}
      />
      <div className="stack" style={{ gap: 18 }}>
        <div className="stack">
          <label htmlFor="count">{songsText(count)}</label>
          <input
            id="count"
            type="range"
            min={1}
            max={6}
            value={count}
            onChange={(e) => setCount(+e.target.value)}
          />
        </div>
        {lengths.length > 0 ? (
          <div className="three" role="group" aria-label="Whose songs?">
            {lengths.map((l) => (
              <button
                key={l.name}
                type="button"
                className="choice"
                aria-pressed={artist === l.name}
                onClick={() => setArtist(l.name)}
              >
                {l.name}
              </button>
            ))}
          </div>
        ) : (
          <Link className="link" href="/artists">
            Pick artists to use their song lengths
          </Link>
        )}
        <PlaceInput
          label="Starting from"
          placeholder="Search for a place"
          value={from}
          onChange={setFrom}
          onError={setError}
        />
        {error && (
          <p className="error" role="alert">
            {error}{" "}
            <button type="button" className="link" onClick={() => setRetry(retry + 1)}>
              Try again
            </button>
          </p>
        )}
        {reach?.source === "sample" && (
          <p className="note">
            These are rough circles, so they cross the sea. Add your openrouteservice key to follow real
            streets.
          </p>
        )}
        {shown.length > 0 ? (
          <ul className="songs">
            {shown.map(({ place, songs }) => (
              <li key={place.label}>
                <span className="pin">{songs}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="song-title">{place.label}</div>
                  <div className="muted">{songsText(songs)} away</div>
                </div>
                <button
                  type="button"
                  className="link"
                  disabled={!!busy}
                  aria-label={`Walk to ${place.label}`}
                  onClick={() => walkTo(place)}
                >
                  {busy === place.label ? "Opening…" : "Walk there"}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          reach && (
            <p className="muted">
              None of our landmarks are this close. Add a song, or start somewhere else.
            </p>
          )
        )}
      </div>
    </main>
  );
}
