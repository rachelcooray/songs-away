"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clock, colour, getPrefs, minutesText, post, songsText, useNow } from "@/lib/client";
import { progress } from "@/lib/progress";
import type { FriendTrip } from "@/lib/types";
import Banner, { type Notice } from "./Banner";
import Icon from "./Icon";

const REACTIONS = [
  ["❤️", "Love"],
  ["👋", "Wave"],
  ["🏃", "Hurry"],
  ["😂", "Laugh"],
  ["☕", "Coffee"],
];

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function FriendView({ id, start }: { id: string; start: FriendTrip }) {
  const [trip, setTrip] = useState(start);
  const [closed, setClosed] = useState(false);
  const [sent, setSent] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [by, setBy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const now = useNow(1000);
  const over = trip.arrived || trip.ended;

  useEffect(() => {
    if (over || closed) return;
    const look = () =>
      post<FriendTrip>("/api/share/live", { action: "look", id })
        .then(setTrip)
        .catch((e: Error) => {
          if (/ended/.test(e.message)) setClosed(true);
        });
    const timer = setInterval(look, 4000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [id, over, closed]);

  const p = now === null ? null : trip.arrived ? ({ state: "arrived" } as const) : progress(trip, now);
  const away = !p || p.state === "arrived" ? 0 : p.songsAway;
  const mins = minutesText(trip.tripSeconds - Math.max(0, ((now ?? trip.startAt) - trip.startAt) / 1000));
  const last = p?.state === "moving" && away === 1;
  const told = useRef(false);
  useEffect(() => {
    if (last && !told.current) {
      told.current = true;
      if (trip.songs.length > 1)
        setNotice({ title: `${trip.name}'s on the last song!`, text: "Nearly there", icon: "flag" });
    }
  }, [last, trip.name, trip.songs.length]);
  useEffect(() => {
    if (p) document.title = p.state === "arrived" ? `${trip.name}'s here!` : `${trip.name} is ${mins} away`;
  }, [p?.state, mins, trip.name]); // eslint-disable-line react-hooks/exhaustive-deps

  async function tell(body: object, done: () => void) {
    setError("");
    try {
      setTrip(await post<FriendTrip>("/api/share/live", { id, by, ...body }));
      done();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!p) return <main className="page friend" />;
  if (trip.ended || closed)
    return (
      <main className="page friend">
        <p className="brand">
          <img className="logo small" src="/logo/songs-away-512.png" alt="" width={26} height={26} />
          Songs Away
        </p>
        <h1>{trip.name} ended the trip</h1>
        <Link className="button" href="/">
          Get Songs Away
        </Link>
      </main>
    );
  if (p.state === "arrived")
    return (
      <main className="page friend">
        <p className="brand">
          <img className="logo small" src="/logo/songs-away-512.png" alt="" width={26} height={26} />
          Songs Away
        </p>
        <div className="records" aria-hidden="true">
          <span
            className="record leaving"
            style={{ "--c": colour(trip.first + trip.songs.length - 1) } as React.CSSProperties}
          />
        </div>
        <h1>{trip.arrived ? `${trip.name}'s here!` : `${trip.name} should be here`}</h1>
        {trip.pick && trip.options[trip.pick.index] && (
          <p className="muted">
            Arrived to {trip.options[trip.pick.index].title}, picked by {trip.pick.by}.
          </p>
        )}
        <div className="stack bottom">
          <p>Meeting someone too?</p>
          <Link className="button" href="/">
            Get Songs Away
          </Link>
        </div>
      </main>
    );

  const current = p.state === "moving" ? p.current : 0,
    song = trip.songs[current],
    rest = trip.songs.slice(current),
    first = trip.first + current;
  const before = trip.songs.slice(0, current).reduce((n, s) => n + s.seconds, 0),
    played =
      p.state === "moving" ? Math.min(song.seconds, Math.max(0, (now! - trip.startAt) / 1000 - before)) : 0;
  const canPick = !trip.pick && trip.options.length > 1 && away > 1,
    picked = trip.pick && trip.options[trip.pick.index];

  return (
    <main className="page friend tinted" style={{ "--song": colour(first) } as React.CSSProperties}>
      <Banner notice={notice} onDone={() => setNotice(null)} />
      <p className="brand">
        <img className="logo small" src="/logo/songs-away-512.png" alt="" width={26} height={26} />
        Songs Away
      </p>
      <div className="records" aria-hidden="true">
        {rest.slice(0, 3).map((_, i) => (
          <span
            key={first + i}
            className="record"
            data-playing={(i === 0 && p.state === "moving") || undefined}
            style={{ "--c": colour(first + i), zIndex: 3 - i } as React.CSSProperties}
          />
        ))}
        {rest.length > 3 && <b>+{rest.length - 3}</b>}
      </div>
      <div className="friend-head">
        <p className="muted">
          {p.state === "waiting" ? `${trip.name} leaves in ${p.minutes} min` : `${trip.name} is on the way`}
        </p>
        <h1 aria-live="polite">{mins} away</h1>
        <p className="muted">
          Arriving around {time(trip.startAt + trip.tripSeconds * 1000)},{" "}
          {last ? "on the final song" : `${songsText(away)} left`}
        </p>
      </div>
      <div className="bars" aria-hidden="true">
        {rest.map((s, i) => (
          <i key={first + i} style={{ flexGrow: s.seconds, background: colour(first + i) }}>
            {i === 0 && <u style={{ width: `${(played / s.seconds) * 100}%` }} />}
          </i>
        ))}
      </div>
      {trip.showSongs && p.state === "moving" && (
        <section className="now-playing">
          <span className="art" style={{ background: colour(first) }}>
            <Icon name="note" size={26} />
          </span>
          <span className="names">
            <small>Listening to</small>
            <b>{song.title}</b>
            <small>{song.artist}</small>
          </span>
          <span className="muted">{clock(Math.max(0, Math.floor(song.seconds - played)))}</span>
        </section>
      )}

      {canPick && (
        <section className="stack">
          <h2>Pick {trip.name}&apos;s final song</h2>
          <ul className="group">
            {trip.options.map((s, i) => (
              <li key={s.title}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={choice === i}
                  onClick={() => setChoice(i)}
                >
                  <span className="names">
                    <b>{s.title}</b>
                    <small>{s.artist}</small>
                  </span>
                  {choice === i && (
                    <span className="tick">
                      <Icon name="check" size={21} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {choice !== null && (
            <form
              className="pick"
              onSubmit={(e) => {
                e.preventDefault();
                tell({ action: "pick", index: choice }, () => {});
              }}
            >
              <input
                aria-label="Your first name"
                placeholder="Your first name"
                value={by}
                maxLength={30}
                autoComplete="given-name"
                onChange={(e) => setBy(e.target.value)}
              />
              <button className="button">Send</button>
            </form>
          )}
        </section>
      )}
      {picked && (
        <section className="group">
          <div className="row">
            <span className="names">
              <small>{trip.pick!.by} picked the final song</small>
              <b>{picked.title}</b>
            </span>
            <span className="tick">
              <Icon name="note" size={21} />
            </span>
          </div>
        </section>
      )}

      {trip.late ? (
        <p className="late-note" role="status">
          {trip.late.answer === "longer"
            ? `${trip.name} is taking a longer way, so you'll arrive together.`
            : trip.late.answer === "same"
              ? `${trip.name} will meet you there.`
              : `${trip.name} knows you're running ${trip.late.minutes} min late.`}
        </p>
      ) : (
        p.state === "moving" &&
        !last && (
          <div className="late-row">
            <span>Running late?</span>
            {[5, 10].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => tell({ action: "late", minutes: m, by: by || getPrefs().name }, () => {})}
              >
                {m} min
              </button>
            ))}
          </div>
        )
      )}
      <section className="reactions" role="group" aria-label={`Send ${trip.name} a reaction`}>
        {REACTIONS.map(([emoji, label]) => (
          <button
            key={emoji}
            type="button"
            aria-label={label}
            data-sent={sent === emoji || undefined}
            onClick={() =>
              tell({ action: "react", emoji }, () => {
                setSent(emoji);
                setTimeout(() => setSent(""), 1500);
              })
            }
          >
            {emoji}
          </button>
        ))}
      </section>
      <p className="muted friend-note" role="status">
        {error || (sent ? "Sent" : `${trip.name}'s location is private.`)}
      </p>
    </main>
  );
}
