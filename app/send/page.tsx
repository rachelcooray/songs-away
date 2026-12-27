"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getPlan, getPrefs, getStart, getTrip, minutesText } from "@/lib/client";
import { progress } from "@/lib/progress";
import { startShare } from "@/lib/share";
import { songsFor } from "@/lib/songs";
import type { Song } from "@/lib/types";

export default function Send() {
  const router = useRouter();
  const [plan, setPlanState] = useState<Song[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [name, setName] = useState("");
  const [delay, setDelay] = useState(0);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [away, setAway] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const songs = getPlan();
    const trip = getTrip();
    if (!songs?.length || !trip) return router.replace("/");
    setPlanState(songs);
    setSeconds(trip.route.seconds);
    setName(getPrefs().name);
    const start = getStart();
    const where =
      start === null
        ? null
        : progress({ songs, startAt: start, tripSeconds: trip.route.seconds }, Date.now());
    setStartAt(where?.state === "moving" ? start : null);
    setAway(
      minutesText(
        where?.state === "moving" ? trip.route.seconds - (Date.now() - start!) / 1000 : trip.route.seconds,
      ),
    );
  }, [router]);

  const message = delay ? `Leaving in ${delay} min, then I'm ${away} away.` : `I'm ${away} away.`;

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const pool = await songsFor(seconds)
        .then((r) => r.songs)
        .catch(() => []);
      setLink(
        await startShare(name, {
          songs: plan,
          pool,
          tripSeconds: seconds,
          delayMinutes: delay,
          elapsedSeconds: startAt === null ? 0 : (Date.now() - startAt) / 1000,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${message} ${link}`);
      setCopied(true);
    } catch {
      setError("Copying didn't work. Select the link and copy it yourself.");
    }
  }
  async function share() {
    if (!navigator.share) return copy();
    try {
      await navigator.share({ text: message, url: link });
    } catch {
      /* they closed the share sheet */
    }
  }

  return (
    <main>
      <form className="page" onSubmit={create}>
        <div className="top">
          <Link className="brand" href="/">
            Songs Away
          </Link>
          <Link className="link" href="/trip">
            Back
          </Link>
        </div>
        <h1>Tell them you&apos;re on your way</h1>
        {!link && (
          <>
            <div className="stack">
              <label htmlFor="name">Your first name</label>
              <input
                id="name"
                value={name}
                maxLength={30}
                autoComplete="given-name"
                required
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            {startAt === null && (
              <div className="stack" role="group" aria-labelledby="leaving">
                <span className="label" id="leaving">
                  Leaving
                </span>
                <div className="three">
                  {[0, 5, 10].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="choice"
                      aria-pressed={delay === m}
                      onClick={() => setDelay(m)}
                    >
                      {m ? `In ${m} min` : "Now"}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        <div className="stack">
          <span className="label">Your message</span>
          <div className="message">
            {message}
            {link && (
              <a
                href={link}
                style={{
                  display: "block",
                  marginTop: 8,
                  fontSize: 14,
                  fontWeight: 500,
                  overflowWrap: "anywhere",
                }}
              >
                {link}
              </a>
            )}
          </div>
        </div>
        <p className="muted">
          They&apos;ll see your name, songs and timing, but not where you are or where you&apos;re going. The
          link stops working after you arrive.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="stack bottom">
          {link ? (
            <>
              <button type="button" className="button" onClick={share}>
                Send link
              </button>
              <button type="button" className="button plain" onClick={copy}>
                {copied ? "Copied" : "Copy link"}
              </button>
            </>
          ) : (
            <button className="button" disabled={busy || !plan.length}>
              {busy ? "Making your link…" : "Make my link"}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
