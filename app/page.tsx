"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStage } from "@/components/MapStage";
import PlaceInput from "@/components/PlaceInput";
import Sheet from "@/components/Sheet";
import Tabs from "@/components/Tabs";
import Where from "@/components/Where";
import Icon from "@/components/Icon";
import Chip, { KINDS, TINT, type Tint } from "@/components/Chip";
import { COLOMBO, findArea, useArea } from "@/lib/place";
import { LANDMARKS } from "@/lib/nearby";
import { getPast, getPrefs, getTrip, post, setTrip, minutesText } from "@/lib/client";
import type { Mode, Place, Route } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [mode, setMode] = useState<Mode>("walk");
  const [askFrom, setAskFrom] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [kind, setKind] = useState("");
  const [near, setNear] = useState<{ place: Place; seconds: number }[] | null>(null);
  const [recent, setRecent] = useState<Place[]>([]);
  const place = useArea(),
    { area } = place;
  const peek = place.ask ? 420 : area?.how === "colombo" && !askFrom ? 400 : askFrom ? 400 : 340;
  useStage({ from, to, bottom: peek }, [from, to, peek]);

  useEffect(() => {
    if (!getPrefs().welcomed) return router.replace("/welcome");
    setRecent(
      getPast()
        .flatMap((t) => (t.place && t.place.label !== "My location" ? [t.place] : []))
        .filter((p, i, all) => all.findIndex((q) => q.label === p.label) === i)
        .slice(0, 4),
    );
    const trip = getTrip();
    if (trip) {
      setFrom(trip.from);
      setMode(trip.mode ?? "walk");
    }
  }, [router]);

  // Start from where they are, or from Colombo, unless they already typed a start.
  useEffect(() => {
    if (!area) return;
    setFrom((old) => (!old || old.label === "My location" || old.label === COLOMBO.label ? area.at : old));
    setNear(null);
    setKind("");
  }, [area]);

  async function go(start: Place, end: Place) {
    setBusy("Finding your way…");
    setError("");
    try {
      const route = await post<Route>("/api/route", { from: start, to: end, mode });
      setTrip({ from: start, to: end, route, mode });
      router.push("/trip");
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }
  // Search, then straight to the preview. We only ask where you are if we can't tell.
  function locate(end: Place | null) {
    const manual = (why: string) => {
      setBusy("");
      setAskFrom(true);
      setError(why);
    };
    if (!navigator.geolocation) return manual("Type where you're starting from.");
    setBusy("Finding you…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { label: "My location", lat: coords.latitude, lon: coords.longitude };
        setFrom(here);
        setBusy("");
        if (end) go(here, end);
      },
      () => manual("We couldn't get your location. Type where you're starting from."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }
  /** The closest places of one kind, in minutes. Tap the same circle again to go back. */
  async function around(id: string) {
    if (kind === id) {
      setKind("");
      setOpen(false);
      return setNear(null);
    }
    setKind(id);
    setNear(null);
    setError("");
    setBusy("Looking nearby…");
    try {
      const at = from ?? (await findArea()).at;
      setFrom(at);
      const { places } = await post<{ places: { place: Place; seconds: number }[] }>("/api/nearby", {
        from: { lat: at.lat, lon: at.lon },
        kind: id,
        seconds: 1200,
        closest: true,
      });
      setOpen(true);
      setNear(places);
    } catch (e) {
      setError((e as Error).message);
      setKind("");
    }
    setBusy("");
  }
  function chooseTo(place: Place | null) {
    setTo(place);
    if (place) {
      if (from) go(from, place);
      else locate(place);
    }
  }
  function chooseFrom(place: Place | null) {
    setFrom(place);
    if (place && to) go(place, to);
  }

  return (
    <>
      <main className="with-tabs">
        <Sheet label="Plan a trip" peek={peek} open={open} onOpen={setOpen}>
          <h1 className="hidden-label">Songs Away</h1>
          <PlaceInput
            bare
            label="Going to"
            placeholder="Where to?"
            value={to}
            onChange={chooseTo}
            onError={setError}
            end={
              <Link className="ask-mic" href="/guide" aria-label="Ask the guide">
                <Icon name="mic" size={21} />
              </Link>
            }
          />
          {!askFrom && !place.ask && (
            <button type="button" className="from-row" onClick={() => setAskFrom(true)}>
              <span className="muted">From</span>
              <span>{from?.label.split(",")[0] ?? "My location"}</span>
              <span className="link">Change</span>
            </button>
          )}
          {askFrom && (
            <PlaceInput
              bare
              label="Starting from"
              placeholder="Starting from"
              value={from}
              onChange={chooseFrom}
              onError={setError}
            />
          )}
          {askFrom && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setAskFrom(false);
                setError("");
                setFrom(null);
                locate(to);
              }}
            >
              Use my location
            </button>
          )}
          {busy && (
            <p className="muted" role="status">
              {busy}
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!askFrom && <Where {...place} />}
          {to && from && !busy && (
            <button type="button" className="button" onClick={() => go(from, to)}>
              Show Route
            </button>
          )}
          {!place.ask && (
            <div className="kinds" role="group" aria-label="Find nearby">
              {KINDS.map(([id, name, icon, tint]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={kind === id}
                  disabled={!!busy && kind !== id}
                  onClick={() => around(id)}
                >
                  <i style={{ background: TINT[tint] }}>
                    <Icon name={icon} size={26} />
                  </i>
                  {name}
                </button>
              ))}
            </div>
          )}
          {near ? (
            <section>
              <h2 className="group-title">
                {from?.label === "My location"
                  ? "Closest to you"
                  : `Closest to ${from?.label.split(",")[0] ?? "you"}`}
              </h2>
              {near.length ? (
                <ul className="group">
                  {near.map(({ place, seconds }) => {
                    const [, , icon, tint] = KINDS.find(([id]) => id === kind)!;
                    return (
                      <li key={place.label}>
                        <button
                          type="button"
                          className="row"
                          disabled={!!busy}
                          onClick={() => chooseTo(place)}
                        >
                          <Chip icon={icon} tint={tint} />
                          <span>{place.label}</span>
                          <b className="in-songs">{minutesText(seconds)}</b>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted">Nothing like that within a 20-minute walk.</p>
              )}
            </section>
          ) : (
            (recent.length > 0 || area?.how !== "away") &&
            !place.ask && (
              <section>
                <h2 className="group-title">{recent.length ? "Recents" : "Suggestions"}</h2>
                <ul className="group">
                  {(recent.length ? recent : LANDMARKS.slice(6, 10)).map((p, i) => (
                    <li key={p.label}>
                      <button type="button" className="row" disabled={!!busy} onClick={() => chooseTo(p)}>
                        <Chip
                          icon={recent.length ? "clock" : "place"}
                          tint={(["indigo", "pink", "teal", "green"] as Tint[])[i % 4]}
                        />
                        <span>{p.label.split(",")[0]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )}
          <h2 className="group-title more-title">Explore</h2>
          <ul className="group">
            <li>
              <Link className="row" href="/radius">
                <Chip icon="radius" tint="green" />
                <span>How far your songs go</span>
                <Icon name="next-row" size={16} />
              </Link>
            </li>
          </ul>
        </Sheet>
      </main>
      <Tabs />
    </>
  );
}
