"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addMusic, myMusic } from "@/lib/mymusic";
import Icon from "@/components/Icon";
import Chip from "@/components/Chip";
import Tabs from "@/components/Tabs";
import { appleLibrary, forgetApple, readyArtists } from "@/lib/apple";
import { builtIn, CREDIT } from "@/lib/builtin";
import { getPast, getPrefs, getTrip, setPlan, setPrefs, songsText, type Past } from "@/lib/client";

const GRID = [
  "Taylor Swift",
  "The Weeknd",
  "Adele",
  "Coldplay",
  "Billie Eilish",
  "Bruno Mars",
  "Arijit Singh",
  "A.R. Rahman",
  "BTS",
  "Ed Sheeran",
  "Dua Lipa",
  "Rihanna",
  "Queen",
  "Fleetwood Mac",
  "Sabrina Carpenter",
  "Olivia Rodrigo",
  "Pink Floyd",
  "Beyoncé",
];

const MAX = 5;

export default function Artists() {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [other, setOther] = useState("");
  const [files, setFiles] = useState(0);
  const [bad, setBad] = useState("");
  const [linked, setLinked] = useState(0);
  const [ready, setReady] = useState(0);
  const [here, setHere] = useState<string[]>([]);
  const [onTrip, setOnTrip] = useState(false);
  const [silent, setSilent] = useState(false);
  const [linking, setLinking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [past, setPast] = useState<Past[]>([]);
  useEffect(() => {
    setPicked(getPrefs().artists);
    setSilent(getPrefs().silent);
    setOnTrip(!!getTrip());
    setFiles(myMusic().length);
    setPast(getPast());
    if (getPrefs().apple) connect();
  }, []);

  async function connect() {
    setLinking(true);
    setTrouble("");
    try {
      const songs = await appleLibrary();
      setLinked(songs.length);
      setReady(songs.filter((s) => s.ready).length);
      const mine = readyArtists(songs);
      setHere(mine);
      setPicked((p) => p.filter((n) => mine.includes(n)));
      setPrefs({ apple: songs.length > 0 });
      setPlan(null);
      if (!songs.length)
        setTrouble("Your Music library has no songs yet. Add some in the Music app, then try again.");
    } catch (e) {
      setTrouble((e as Error).message);
      setPrefs({ apple: false });
    }
    setLinking(false);
  }
  function sound(on: boolean) {
    setSilent(!on);
    setPrefs({ silent: !on });
    setPlan(null);
  }
  function disconnect() {
    forgetApple();
    setLinked(0);
    setHere([]);
    setPrefs({ apple: false });
    setPlan(null);
  }

  async function upload(list: FileList | null) {
    const failed = await addMusic([...(list ?? [])]);
    setFiles(myMusic().length);
    setPlan(null);
    setBad(failed.length ? `We couldn't read ${failed.join(", ")}.` : "");
  }

  // Choices save as you tap, like Settings.
  function toggle(name: string) {
    const next = picked.includes(name)
      ? picked.filter((n) => n !== name)
      : picked.length < MAX
        ? [...picked, name]
        : picked;
    setPicked(next);
    setPrefs({ artists: next });
    setPlan(null);
  }
  const names = [...new Set(linked ? here : [...GRID, ...added, ...picked])];

  function add(event: React.FormEvent) {
    event.preventDefault();
    const name = other.trim();
    if (!name) return;
    const known = names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name;
    setAdded((a) => [...a, known]);
    if (!picked.includes(known)) toggle(known);
    setOther("");
  }

  return (
    <>
      <main className="page tabbed">
        <div className="library-head">
          <h1 className="large">Library</h1>
          {onTrip && (
            <button type="button" className="link" onClick={() => router.push("/trip")}>
              Back to trip
            </button>
          )}
        </div>
        {!linked && !files && (
          <section>
            <h2 className="group-title">Songs</h2>
            <ul className="group">
              <li>
                <button type="button" className="row" aria-pressed={!silent} onClick={() => sound(true)}>
                  <Chip icon="note" tint="pink" />
                  <span>Built-in songs</span>
                  {!silent && (
                    <span className="tick">
                      <Icon name="check" size={21} />
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button type="button" className="row" aria-pressed={silent} onClick={() => sound(false)}>
                  <Chip icon="mute" tint="teal" />
                  <span>By artist, no sound</span>
                  {silent && (
                    <span className="tick">
                      <Icon name="check" size={21} />
                    </span>
                  )}
                </button>
              </li>
            </ul>
            <p className="group-note">
              {builtIn.length} built-in songs by{" "}
              <a href={CREDIT.url} target="_blank" rel="noopener noreferrer">
                {CREDIT.name}
              </a>
              ,{" "}
              <a href={CREDIT.licence} target="_blank" rel="noopener noreferrer">
                CC BY 4.0
              </a>
              .
            </p>
          </section>
        )}
        <section className="card stack">
          <h2 className="with-chip">
            <Chip icon="library" tint="red" />
            Apple Music
          </h2>
          {linked ? (
            <>
              <p>
                {ready.toLocaleString()} of your {linked.toLocaleString()} songs are downloaded.
              </p>
              <p className="muted">
                Trips only use downloaded songs. Download more in the Music app to add them.
              </p>
              <button type="button" className="link" onClick={disconnect}>
                Disconnect
              </button>
            </>
          ) : (
            <>
              <p className="muted">
                Play real songs from your library while you travel. Works on your own Mac for now.
              </p>
              <button type="button" className="button" disabled={linking} onClick={connect}>
                {linking ? "Reading your library…" : "Connect Apple Music"}
              </button>
            </>
          )}
          {trouble && (
            <p className="error" role="alert">
              {trouble}
            </p>
          )}
        </section>
        {(linked > 0 || silent) && (
          <>
            <div className="stack">
              <h2>Artists</h2>
              <p className="muted">
                {linked
                  ? `Choose up to ${MAX}, or none to use everything you've downloaded.`
                  : `Choose three to start, up to ${MAX}.`}
              </p>
            </div>
            <ul className="group">
              {names.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    className="row"
                    aria-pressed={picked.includes(name)}
                    disabled={picked.length >= MAX && !picked.includes(name)}
                    onClick={() => toggle(name)}
                  >
                    <span>{name}</span>
                    {picked.includes(name) && (
                      <span className="tick">
                        <Icon name="check" size={21} />
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {!linked && (
              <form className="stack" onSubmit={add}>
                <label htmlFor="other">Someone else</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    id="other"
                    value={other}
                    maxLength={80}
                    placeholder="Artist name"
                    onChange={(e) => setOther(e.target.value)}
                  />
                  <button
                    className="choice"
                    style={{ flex: "none", padding: "6px 20px" }}
                    disabled={picked.length >= MAX}
                  >
                    Add
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        <div className="stack">
          <ul className="group">
            <li className="row file-row">
              <Chip icon="folder" tint="orange" />
              <label htmlFor="files">Add your own music files</label>
              <span className="link">{files ? `${files} added` : "Choose"}</span>
              <input
                id="files"
                type="file"
                accept="audio/*"
                multiple
                onChange={(e) => upload(e.target.files)}
              />
            </li>
          </ul>
          <p className="group-note">
            {files ? "Trips will use these." : "They play inside the app and never leave this device."}
          </p>
          {bad && (
            <p className="error" role="alert">
              {bad}
            </p>
          )}
        </div>
        {past.length > 0 && (
          <section className="stack">
            <h2>Past trips</h2>
            <ul className="plain-list">
              {past.map((t) => (
                <li key={t.when}>
                  <b>{t.to}</b>
                  <span className="muted">
                    {songsText(t.songs)},{" "}
                    {new Date(t.when).toLocaleDateString([], { day: "numeric", month: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <Tabs />
    </>
  );
}
