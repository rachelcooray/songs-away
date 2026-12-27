"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { appleLibrary, canConnect, readyArtists } from "@/lib/apple";
import { getPrefs, setPrefs, songsText } from "@/lib/client";

// The route drawn on the picture, traced in the picture's own pixels.
const ROUTE =
  "M190 1060L270 1010L300 962L345 888L382 866L425 856L437 836L440 785L520 738L598 700L616 682L601 640L567 586L574 560L600 550L679 536L733 512L742 452L757 440L868 432L877 385";

/** Where each song starts, how long it is, and its colour in the app. */
const SONGS: [number, number, string][] = [
  [0, 0.36, "#5856d6"],
  [0.36, 0.35, "#d9730d"],
  [0.71, 0.29, "#2b8a57"],
];

const MAX = 5;

function Picture({ onAway }: { onAway: (songs: number) => void }) {
  const line = useRef<SVGPathElement>(null),
    dot = useRef<SVGGElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0,
      shown = -1;
    const began = performance.now(),
      path = line.current!,
      length = path.getTotalLength();
    const tick = (now: number) => {
      const t = ((now - began) / 1000) % 15,
        along = Math.min(1, t / 12),
        { x, y } = path.getPointAtLength(along * length);
      dot.current?.setAttribute("transform", `translate(${x} ${y})`);
      const songs = along >= 1 ? 0 : along < SONGS[1][0] ? 3 : along < SONGS[2][0] ? 2 : 1;
      if (songs !== shown) onAway((shown = songs));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onAway]);
  return (
    <svg viewBox="0 0 1122 1402" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image href="/welcome/map.jpg" width="1122" height="1402" />
      <path ref={line} d={ROUTE} className="edge" />
      {SONGS.map(([start, length, c]) => (
        <path
          key={c}
          d={ROUTE}
          className="song"
          pathLength={1}
          stroke={c}
          strokeDasharray={`0 ${start} ${length} 2`}
        />
      ))}
      <g ref={dot} className="traveller" transform="translate(190 1060)">
        <circle r="34" fill="#fff" />
        <circle r="24" fill="#0a7aff" />
      </g>
    </svg>
  );
}

export default function Welcome() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [away, setAway] = useState(3);
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState("");
  const [music, setMusic] = useState<"builtin" | "apple">("builtin");
  const [artists, setArtists] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const p = getPrefs();
    setName(p.name);
    setPhoto(p.photo);
    setPicked(p.artists);
    if (location.hash === "#setup") setStep(1);
  }, []);

  const done = () => {
    setPrefs({ welcomed: true });
    router.replace("/");
  };
  async function choosePhoto(file?: File) {
    if (!file) return;
    try {
      const image = await createImageBitmap(file),
        size = Math.min(image.width, image.height),
        canvas = document.createElement("canvas");
      canvas.width = canvas.height = 224;
      canvas
        .getContext("2d")!
        .drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 224, 224);
      setPhoto(canvas.toDataURL("image/jpeg", 0.85));
      setError("");
    } catch {
      setError("We couldn't open that picture. Try a different one.");
    }
  }
  async function afterMusic() {
    if (music === "builtin") {
      setPrefs({ apple: false, silent: false });
      return done();
    }
    if (!canConnect())
      return setError(
        "Apple Music only connects on your Mac for now. Use the built-in songs on this device.",
      );
    setBusy(true);
    setError("");
    try {
      const names = readyArtists(await appleLibrary());
      if (!names.length)
        throw new Error(
          "No downloaded songs yet. Download some in the Music app, or use the built-in songs.",
        );
      setPrefs({ apple: true });
      setArtists(names.slice(0, 12));
      setPicked((p) => p.filter((n) => names.includes(n)));
      setStep(3);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  if (step === 0)
    return (
      <main className="welcome">
        <div className="welcome-map">
          <Picture onAway={setAway} />
        </div>
        <div className="welcome-body">
          <img className="logo" src="/logo/songs-away-512.png" alt="" width={84} height={84} />
          <h1>Songs Away</h1>
          <p className="tagline">Meet in the middle, with music all the way.</p>
          <p className="count" aria-hidden="true">
            {away ? `${away * 4} min away, ${songsText(away)}` : "You're here"}
          </p>
          <button type="button" className="button" onClick={done}>
            Get Started
          </button>
        </div>
      </main>
    );

  return (
    <main className="welcome">
      <button
        type="button"
        className="round top-left"
        aria-label="Back"
        onClick={() => {
          setError("");
          if (step === 1) router.push("/profile");
          else setStep(step - 1);
        }}
      >
        <Icon name="back" />
      </button>
      {step === 1 && (
        <form
          className="steps"
          onSubmit={(e) => {
            e.preventDefault();
            setPrefs({ name: name.trim(), photo });
            setError("");
            setStep(2);
          }}
        >
          <h1>What should we call you?</h1>
          <label className="photo">
            {photo ? <img src={photo} alt="Your picture" /> : <Icon name="person" size={48} />}
            <input
              type="file"
              accept="image/*"
              aria-label="Add a picture"
              onChange={(e) => choosePhoto(e.target.files?.[0])}
            />
          </label>
          <input
            aria-label="First name"
            placeholder="First name"
            value={name}
            maxLength={30}
            autoComplete="given-name"
            onChange={(e) => setName(e.target.value)}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button">{name.trim() ? "Continue" : "Skip"}</button>
        </form>
      )}
      {step === 2 && (
        <div className="steps">
          <h1>Where do you listen?</h1>
          <ul className="group">
            {(
              [
                ["builtin", "Built-in songs"],
                ["apple", "Apple Music"],
              ] as const
            ).map(([id, label]) => (
              <li key={id}>
                <button
                  type="button"
                  className="row"
                  aria-pressed={music === id}
                  onClick={() => {
                    setMusic(id);
                    setError("");
                  }}
                >
                  <span>{label}</span>
                  {music === id && (
                    <span className="tick">
                      <Icon name="check" size={21} />
                    </span>
                  )}
                </button>
              </li>
            ))}
            <li>
              <button type="button" className="row" disabled>
                <span>Spotify</span>
                <span className="muted">Not yet</span>
              </button>
            </li>
          </ul>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="button" disabled={busy} onClick={afterMusic}>
            {busy ? "Reading your library…" : "Continue"}
          </button>
        </div>
      )}
      {step === 3 && (
        <div className="steps">
          <h1>Who do you love listening to?</h1>
          <ul className="circles">
            {artists.map((a) => {
              const on = picked.includes(a);
              return (
                <li key={a}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={!on && picked.length >= MAX}
                    onClick={() => setPicked(on ? picked.filter((n) => n !== a) : [...picked, a])}
                  >
                    <i>
                      {on ? (
                        <Icon name="check" size={34} />
                      ) : (
                        a
                          .split(/\s+/)
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join("")
                          .toUpperCase()
                      )}
                    </i>
                    <span>{a}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="button"
            onClick={() => {
              setPrefs({ artists: picked });
              done();
            }}
          >
            {picked.length ? "Continue" : "Use everything"}
          </button>
        </div>
      )}
    </main>
  );
}
