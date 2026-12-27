"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { useStage } from "@/components/MapStage";
import Link from "next/link";
import Sheet from "@/components/Sheet";
import SongRow from "@/components/SongRow";
import { apple } from "@/lib/apple";
import {
  addPast,
  clock,
  colour,
  getLocked,
  getPlan,
  getPrefs,
  getRemoved,
  getShare,
  getStart,
  getTrip,
  post,
  setLocked,
  setPlan,
  setPrefs,
  setRemoved,
  setShare,
  setStart,
  setTrip,
  minutesText,
  songsText,
  type Trip,
} from "@/lib/client";
import { player } from "@/lib/audio";
import { endWith, startShare, syncShare } from "@/lib/share";
import Banner, { type Notice } from "@/components/Banner";
import { songsFor } from "@/lib/songs";
import { pointAt } from "@/lib/split";
import { matchPosition, metresBetweenTimes, nextTurn, roundMetres, songAt } from "@/lib/navigate";
import { pickSongs, removeSong, swapSong, totalSeconds } from "@/lib/picker";
import type { Place, Route, Song } from "@/lib/types";

const PEEK = 290;
const turnIcon = (text: string): IconName =>
  /left/i.test(text) ? "left" : /right/i.test(text) ? "right" : "up";

export default function Journey() {
  const router = useRouter();
  const [trip, setTripState] = useState<Trip | null>(null);
  const [, draw] = useState(0);
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Your friend is running late, and we can stretch the walk to match. */
  const [late, setLate] = useState<{ by: string; minutes: number } | null>(null);
  const [finding, setFinding] = useState(false);
  const heard = useRef(false),
    answer = useRef<"longer" | "same" | undefined>(undefined);
  const [showSongs, setShowSongs] = useState(true);
  const [editing, setEditing] = useState(false);
  const [voice, setVoice] = useState(false);
  const warned = useRef("");
  const checked = useRef(0);
  // The Music app can take a while to load a song, so nothing counts as finished until we've seen it playing.
  const started = useRef({ id: "", asked: 0, failed: 0 });
  const play = useRef({ songs: [] as Song[], index: 0, head: 0, on: true });
  const place = useRef({ t: 0, at: 0, gps: false, seen: false, misses: 0, routing: false, last: 0 });
  const pool = useRef<Song[]>([]);
  const live = useRef<Trip | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  live.current = trip;

  const elapsed = () => place.current.t + (Date.now() - place.current.at) / 1000;
  const left = () => (live.current ? live.current.route.seconds - elapsed() : 0);

  /** Load the current song. Songs without a file only keep time. */
  const cue = useCallback(() => {
    const p = play.current,
      a = audio.current,
      song = p.songs[p.index];
    if (!a) return;
    if (song?.apple) {
      a.pause();
      a.removeAttribute("src");
      checked.current = Date.now() + 1000;
      Object.assign(started.current, { id: "", asked: Date.now() });
      apple("play", song.apple)
        .then(() => (p.head > 3 ? apple("seek", Math.round(p.head)) : null))
        .then(() => (p.on ? null : apple("pause")))
        .catch((e) => {
          p.on = false;
          setNote(e.message);
        });
      return;
    }
    if (!song?.file) {
      a.pause();
      a.removeAttribute("src");
      return;
    }
    if (a.src !== new URL(song.file, location.href).href) a.src = song.file;
    a.currentTime = p.head;
    // Changing song cuts off the last play(), which is fine. Only a browser refusing sound needs a tap from you.
    if (p.on)
      a.play().catch((e) => {
        if (e.name === "AbortError") return;
        p.on = false;
        setNote("Tap play to start the sound.");
        draw((n) => n + 1);
      });
  }, []);

  /** Choose everything after the current song again, to fit the time that's left. */
  const refit = useCallback((target: number) => {
    const p = play.current,
      locked = getLocked(),
      kept = p.songs.slice(0, p.index + 1);
    const held = p.songs.slice(p.index + 1).filter((s) => locked.includes(s.id)),
      used = new Set([...kept, ...held].map((s) => s.id));
    const room = target - totalSeconds(held);
    p.songs = [
      ...kept,
      ...(room < 45
        ? []
        : pickSongs(
            pool.current.filter((s) => !used.has(s.id)),
            room,
            Math.random,
            [...kept, ...held],
          )),
      ...held,
    ];
  }, []);

  const step = useCallback(
    (skipped: boolean) => {
      const p = play.current;
      if (skipped) {
        const [gone] = p.songs.splice(p.index, 1);
        if (gone) pool.current = pool.current.filter((s) => s.id !== gone.id);
        p.index--;
        refit(left());
      } else if (Math.abs(totalSeconds(p.songs.slice(p.index + 1)) - left()) > 45) refit(left());
      if (p.index + 1 < p.songs.length) {
        p.index++;
        p.head = 0;
        p.on = true;
        cue();
      } else {
        p.index = Math.max(0, p.index);
        p.head = p.songs[p.index]?.seconds ?? 0;
        p.on = false;
        audio.current?.pause();
        if (p.songs[p.index]?.apple) apple("pause").catch(() => {});
      }
      draw((n) => n + 1);
    },
    [cue, refit],
  );

  useEffect(() => {
    const saved = getTrip(),
      plan = getPlan();
    if (!saved || !plan?.length) return router.replace("/");
    const begun = getStart() ?? Date.now();
    setStart(begun);
    const gone = Math.max(0, (Date.now() - begun) / 1000),
      index = songAt(plan, gone);
    play.current = {
      songs: plan,
      index,
      head: Math.min(plan[index].seconds, gone - totalSeconds(plan.slice(0, index))),
      on: true,
    };
    place.current = { ...place.current, t: 0, at: begun };
    setTripState(saved);
    setName(getPrefs().name);
    setVoice(getPrefs().voice);
    setShowSongs(getPrefs().showSongs);
    pool.current = plan;
    songsFor(saved.route.seconds)
      .then(({ songs }) => {
        pool.current = songs;
      })
      .catch(() => {});
  }, [router]);
  useEffect(() => {
    audio.current = player();
    return () => {
      player().pause();
    };
  }, []);
  useEffect(() => {
    if (trip) cue();
  }, [!!trip, cue]);

  useEffect(() => {
    let last = Date.now();
    const timer = setInterval(() => {
      const p = play.current,
        a = audio.current,
        song = p.songs[p.index],
        now = Date.now();
      if (song && p.on) {
        if (song.file && a) p.head = a.currentTime;
        else if (song.apple) {
          if (started.current.id === song.apple)
            p.head = Math.min(song.seconds, p.head + (now - last) / 1000);
          // Ask the Music app where it really is every couple of seconds.
          if (now > checked.current) {
            checked.current = now + (started.current.id ? 4000 : 1500);
            const asked = started.current.asked;
            apple("state")
              .then((m) => {
                if (
                  play.current.songs[play.current.index] !== song ||
                  !play.current.on ||
                  started.current.asked !== asked
                )
                  return;
                const s = started.current,
                  waited = Date.now() - asked;
                if (m.on && m.id === song.apple) {
                  s.id = m.id;
                  if (m.at > 5) s.failed = 0;
                  p.head = m.at;
                } else if (s.id === song.apple && (p.head > song.seconds - 6 || (m.on && m.id))) step(false);
                else if (s.id === song.apple && m.id)
                  p.on = false; // Paused in the Music app itself.
                else if (s.id === song.apple || waited > 20_000) {
                  // The Music app gave up on it. Move on, unless nothing is playing at all.
                  if (++s.failed > 3) {
                    p.on = false;
                    setNote(
                      "The Music app isn't playing anything. Open it, play any song there, then come back.",
                    );
                  } else {
                    setNote(`The Music app couldn't play ${song.title}, so we picked another.`);
                    step(true);
                  }
                }
              })
              .catch(() => {});
          }
        } else if ((p.head += (now - last) / 1000) >= song.seconds) step(false);
      }
      last = now;
      draw((n) => n + 1);
    }, 500);
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock
      ?.request("screen")
      .then((l) => {
        lock = l;
      })
      .catch(() => {});
    return () => {
      clearInterval(timer);
      lock?.release();
    };
  }, [step]);

  /** Carry on from here on a different route, and change the next songs to fit. */
  const follow = useCallback(
    (from: Place, route: Route) => {
      const now = live.current!,
        next = { ...now, from, route },
        p = play.current;
      Object.assign(place.current, { t: 0, at: Date.now(), misses: 0 });
      live.current = next;
      refit(route.seconds - ((p.songs[p.index]?.seconds ?? 0) - p.head));
      {
        const kept = getShare();
        setTrip(next);
        setShare(kept);
      }
      setPlan(p.songs.slice(p.index));
      setStart(Date.now());
      setTripState(next);
    },
    [refit],
  );

  // Follow your real position. A few misses in a row, after being on the route, means a wrong turn.
  useEffect(() => {
    if (!navigator.geolocation) return;
    const watch = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        const now = live.current,
          g = place.current,
          here = { lat: coords.latitude, lon: coords.longitude };
        if (!now || g.routing) return;
        const t = matchPosition(now.route.points, here, 60, elapsed());
        if (t !== null) {
          Object.assign(g, { t, at: Date.now(), gps: true, seen: true, misses: 0 });
          return;
        }
        g.gps = false;
        if (!g.seen || ++g.misses < 3 || Date.now() - g.last < 20_000) return;
        g.routing = true;
        g.last = Date.now();
        try {
          const from = { label: "My location", ...here };
          const route = await post<Route>("/api/route", { from, to: now.to, mode: now.mode });
          follow(from, route);
          g.gps = true;
          setNote("You left the route, so we found a new way and changed your next songs to fit.");
        } catch (e) {
          setNote((e as Error).message);
        }
        g.routing = false;
      },
      () => {
        place.current.gps = false;
      },
      { enableHighAccuracy: true, maximumAge: 2000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [follow]);

  const p = play.current,
    song = p.songs[p.index];
  const past = Math.max(0, Math.round((elapsed() - p.head) / 5) * 5);
  const ahead = p.songs.slice(p.index);
  const key = ahead.map((s) => s.id).join();
  const shown = useRef({ key: "", songs: [] as Song[] });
  if (shown.current.key !== key) shown.current = { key, songs: ahead };

  function toggle() {
    p.on = !p.on;
    if (song?.apple) {
      checked.current = Date.now() + 1500;
      apple(p.on ? "resume" : "pause").catch((e) => setNote(e.message));
    } else if (song?.file && audio.current) {
      if (p.on) {
        setNote("");
        audio.current.play().catch(() => {});
      } else audio.current.pause();
    }
    draw((n) => n + 1);
  }
  function back() {
    if (p.head < 3 && p.index > 0) p.index--;
    p.head = 0;
    p.on = true;
    cue();
    draw((n) => n + 1);
  }
  function seek(to: number) {
    p.head = to;
    if (song?.apple) {
      checked.current = Date.now() + 1500;
      apple("seek", to).catch(() => {});
    }
    if (song?.file && audio.current) audio.current.currentTime = to;
    draw((n) => n + 1);
  }
  function change(i: number, how: "swap" | "delete") {
    const target = Math.max(0, left()) + p.head,
      gone = ahead[i];
    if (how === "delete") {
      pool.current = pool.current.filter((s) => s.id !== gone.id);
      setRemoved([...getRemoved(), gone.id]);
    }
    p.songs = [
      ...p.songs.slice(0, p.index),
      ...(how === "swap" ? swapSong : removeSong)(ahead, i, pool.current, target),
    ];
    draw((n) => n + 1);
  }
  async function wait(longer: boolean) {
    if (!longer || !trip) {
      answer.current = "same";
      return setLate(null);
    }
    setFinding(true);
    try {
      const at = pointAt(trip.route.points, Math.max(0, elapsed())),
        from = { label: "My location", lat: at.lat, lon: at.lon };
      const route = await post<Route>("/api/route", {
        from,
        to: trip.to,
        mode: "walk",
        longer: late!.minutes * 60,
      });
      follow(from, route);
      answer.current = "longer";
      setNotice({
        title: "Your longer walk is ready",
        text: `You'll arrive when ${late!.by} does`,
        icon: "note",
      });
    } catch (e) {
      answer.current = "same";
      setNote((e as Error).message);
    }
    setFinding(false);
    setLate(null);
    sync.current().catch(() => {});
  }
  function finish() {
    sync.current(true).catch(() => {});
    setShare(null);
    audio.current?.pause();
    if (song?.apple) apple("pause").catch(() => {});
    if (trip)
      addPast({ to: trip.to.label.split(",")[0], songs: p.index + 1, when: Date.now(), place: trip.to });
    window.speechSynthesis?.cancel();
    setStart(null);
    router.push("/trip");
  }
  async function share(event: React.FormEvent) {
    event.preventDefault();
    try {
      setLink(
        await startShare(name, {
          songs: ahead,
          pool: pool.current,
          tripSeconds: Math.max(60, left()) + p.head,
          elapsedSeconds: p.head,
          first: p.index,
        }),
      );
    } catch (e) {
      setNote((e as Error).message);
      dialog.current?.close();
    }
  }
  async function send() {
    const text = `I'm ${minutesText(left())} away.`;
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text, url: link });
      dialog.current?.close();
    } catch {
      /* they closed the share sheet */
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`I'm ${minutesText(left())} away. ${link}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const at = Math.max(0, elapsed()),
    rest = trip ? trip.route.seconds - at : 0;
  const arrived = !!trip && rest <= (place.current.gps ? 15 : 0);
  const turn = !trip || arrived ? null : nextTurn(trip.route.points, trip.route.steps ?? [], at);
  const tick = Math.round(at * 2) / 2;
  useStage(
    {
      from: trip?.from,
      to: trip?.to,
      points: trip?.route.points,
      songs: shown.current.songs,
      offset: past,
      first: p.index,
      elapsed: trip ? at : null,
      bottom: PEEK,
    },
    [trip, key, past, tick],
  );

  // Keep a shared link up to date, and bring back what friends did.
  const sync = useRef(async (_ended?: boolean) => {});
  sync.current = async (ended = false) => {
    const share = getShare();
    if (!share || !trip) return;
    const {
      pick,
      reactions,
      late: running,
    } = await syncShare(share, {
      songs: ahead,
      tripSeconds: Math.max(0, left()) + p.head,
      elapsedSeconds: p.head,
      first: p.index,
      arrived,
      ended: ended && !arrived,
      answer: answer.current,
    });
    if (running && !running.answer && !heard.current && trip.mode !== "car" && !arrived) {
      heard.current = true;
      navigator.vibrate?.(30);
      setLate(running);
    }
    const latest = getShare();
    if (ended || !latest || latest.id !== share.id) return;
    if (pick && !latest.picked && share.options[pick.index]) {
      const song = share.options[pick.index],
        next = endWith(p.songs, p.index, song);
      if (next !== p.songs) {
        p.songs = next;
        setLocked([...getLocked(), song.id]);
        setNotice({
          title: `${pick.by} picked your final song`,
          text: `${song.title}, ${song.artist}`,
          icon: "note",
        });
      }
      latest.picked = true;
    } else if (reactions.length > latest.seen) {
      const { emoji, by } = reactions[reactions.length - 1];
      latest.seen = reactions.length;
      setNotice({ title: by, text: "Sent you a reaction", emoji });
    }
    setShare(latest);
    draw((n) => n + 1);
  };
  useEffect(() => {
    const timer = setInterval(() => {
      sync.current().catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    sync.current().catch(() => {});
  }, [key, arrived, showSongs]);

  // A buzz and, if you want it, a spoken direction shortly before each turn.
  const near =
    turn && turn.metres < (trip?.mode === "car" ? 180 : 35)
      ? `${turn.t}${turn.text}`
      : arrived
        ? "arrived"
        : "";
  useEffect(() => {
    if (!near || warned.current === near) return;
    warned.current = near;
    navigator.vibrate?.([60, 60, 60]);
    if (voice && window.speechSynthesis)
      window.speechSynthesis.speak(
        new SpeechSynthesisUtterance(near === "arrived" ? "You've arrived." : near.replace(/^[\d.]+/, "")),
      );
  }, [near, voice]);

  // Lock screen and headphone buttons, for music played by this page.
  const keys = useRef({ toggle, back, skip: () => step(true) });
  keys.current = { toggle, back, skip: () => step(true) };
  useEffect(() => {
    const m = navigator.mediaSession;
    if (!m || !song?.file) return;
    m.metadata = new MediaMetadata({ title: song.title, artist: song.artist, album: "Songs Away" });
    m.setActionHandler("play", () => keys.current.toggle());
    m.setActionHandler("pause", () => keys.current.toggle());
    m.setActionHandler("nexttrack", () => keys.current.skip());
    m.setActionHandler("previoustrack", () => keys.current.back());
  }, [song?.id, song?.file, song?.title, song?.artist]);

  useEffect(() => {
    const a = player();
    a.onended = () => step(false);
    a.onerror = () => {
      const now = p.songs[p.index];
      if (now?.file) {
        p.songs[p.index] = { ...now, file: undefined };
        setNote("That song isn't available any more, so it won't play.");
      }
    };
    return () => {
      a.onended = null;
      a.onerror = null;
    };
  });

  if (!trip || !song) return <main />;
  const during = turn ? songAt(ahead, turn.t - at + p.head) : 0;
  const silent = !song.file && !song.apple;
  const full = totalSeconds(ahead) || 1;

  return (
    <main className="playing" style={{ "--song": colour(p.index) } as React.CSSProperties}>
      <Banner notice={notice} onDone={() => setNotice(null)} />
      {late && (
        <section className="late" role="alertdialog" aria-label={`${late.by} is running late`}>
          <b>
            {late.by}&apos;s running {late.minutes} min late
          </b>
          <p>Take a longer way and arrive together? Your songs and your coffee will move too.</p>
          <div className="two">
            <button type="button" className="button plain" disabled={finding} onClick={() => wait(false)}>
              Keep My Route
            </button>
            <button type="button" className="button" disabled={finding} onClick={() => wait(true)}>
              {finding ? "Finding…" : "Go the Long Way"}
            </button>
          </div>
        </section>
      )}
      <div className="direction" role="status">
        <Icon name={arrived ? "flag" : turn ? turnIcon(turn.text) : "up"} size={46} />
        <div>
          <strong>
            {arrived
              ? "You've arrived"
              : turn
                ? roundMetres(turn.metres)
                : roundMetres(metresBetweenTimes(trip.route.points, at, trip.route.seconds))}
          </strong>
          <span>
            {arrived
              ? trip.to.label.split(",")[0]
              : turn
                ? turn.text
                : `Straight on to ${trip.to.label.split(",")[0]}`}
          </span>
          {turn && during > 0 && <small>During {ahead[during].title}</small>}
        </div>
      </div>
      <Sheet
        label="Now playing"
        peek={PEEK}
        open={open}
        onOpen={setOpen}
        footer={
          <div className="ends">
            <button
              type="button"
              className="link share-eta"
              aria-label="Send to a friend"
              disabled={arrived}
              onClick={() => {
                setLink("");
                setCopied(false);
                dialog.current?.showModal();
              }}
            >
              <Icon name="share" />
              Share
            </button>
            <button
              type="button"
              className="plain-icon"
              aria-label="Spoken directions"
              aria-pressed={voice}
              onClick={() => {
                setPrefs({ voice: !voice });
                setVoice(!voice);
              }}
            >
              <Icon name="voice" />
            </button>
            <button type="button" className="end" onClick={finish}>
              {arrived ? "Done" : trip.mode === "car" ? "End Drive" : "End Walk"}
            </button>
          </div>
        }
      >
        <div className="away">
          <h1>{arrived ? "Right on time" : `${minutesText(rest)} away`}</h1>
          <span className="muted">
            {arrived ? "" : ahead.length === 1 ? "Final song" : songsText(ahead.length)}
          </span>
        </div>
        <div className="bars" aria-hidden="true">
          {ahead.map((s, i) => (
            <i key={s.id} style={{ flexGrow: s.seconds / full, background: colour(i + p.index) }}>
              {i === 0 && <u style={{ width: `${Math.min(100, (p.head / s.seconds) * 100)}%` }} />}
            </i>
          ))}
        </div>
        <div className="now-playing">
          <span className="art" style={{ background: colour(p.index) }}>
            <Icon name="note" size={26} />
          </span>
          <span className="names">
            <b>{song.title}</b>
            <small>{song.artist}</small>
          </span>
          <button type="button" aria-label={p.on ? "Pause" : "Play"} onClick={toggle}>
            <Icon name={p.on ? "pause" : "play"} size={32} />
          </button>
          <button type="button" aria-label="Skip song" onClick={() => step(true)}>
            <Icon name="next" size={32} />
          </button>
        </div>
        {silent && (
          <p className="muted">
            No sound yet.{" "}
            <Link className="link" href="/artists">
              Connect your music
            </Link>
          </p>
        )}
        {note && (
          <p className="note" role="status">
            {note}
          </p>
        )}
        {trip.route.source === "sample" && (
          <p className="note">Sample route with made-up turns. Don&apos;t follow it.</p>
        )}
        <div className="scrub">
          <button type="button" aria-label="Previous song" onClick={back}>
            <Icon name="prev" />
          </button>
          <span>{clock(Math.min(song.seconds, Math.floor(p.head)))}</span>
          <input
            type="range"
            aria-label="Position in the song"
            min={0}
            max={song.seconds}
            value={Math.min(song.seconds, Math.round(p.head))}
            onChange={(e) => seek(+e.target.value)}
          />
          <span>{clock(song.seconds)}</span>
        </div>
        {ahead.length > 1 && (
          <>
            <div className="away">
              <h2>Up next</h2>
              <button type="button" className="link" onClick={() => setEditing(!editing)}>
                {editing ? "Done" : "Edit"}
              </button>
            </div>
            <ol className="playlist">
              {ahead.slice(1).map((s, i) => (
                <SongRow
                  key={s.id}
                  song={s}
                  index={i + p.index + 1}
                  editing={editing}
                  onEdit={() => setEditing(true)}
                  onSwap={() => change(i + 1, "swap")}
                  onDelete={() => change(i + 1, "delete")}
                />
              ))}
            </ol>
          </>
        )}
        <p className="muted">
          {place.current.gps
            ? "Following your location. Only you can see it."
            : "Going by the clock. Allow location and stay on the route to follow where you really are."}
        </p>
      </Sheet>
      <dialog ref={dialog} aria-labelledby="send-title">
        <form className="stack" style={{ gap: 14 }} onSubmit={share}>
          <h2 id="send-title">I&apos;m {minutesText(rest)} away</h2>
          {link ? (
            <>
              <a href={link} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: "anywhere" }}>
                {link}
              </a>
              <button type="button" className="button" onClick={send}>
                Send
              </button>
              <button type="button" className="button plain" onClick={copy}>
                {copied ? "Copied" : "Copy message"}
              </button>
            </>
          ) : (
            <>
              <label htmlFor="who">Your first name</label>
              <input
                id="who"
                value={name}
                maxLength={30}
                required
                onChange={(e) => setName(e.target.value)}
              />
              <div className="row" style={{ padding: 0 }}>
                <label htmlFor="show">Show what I&apos;m playing</label>
                <input
                  id="show"
                  type="checkbox"
                  role="switch"
                  className="switch"
                  checked={showSongs}
                  onChange={(e) => {
                    setPrefs({ showSongs: e.target.checked });
                    setShowSongs(e.target.checked);
                  }}
                />
              </div>
              <p className="muted">They won&apos;t see where you are or where you&apos;re going.</p>
              <button className="button">Make my link</button>
            </>
          )}
          <button type="button" className="link" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </form>
      </dialog>
    </main>
  );
}
