"use client";
import { useEffect, useState } from "react";
import PlaceInput from "./PlaceInput";
import { getPrefs, setPrefs } from "@/lib/client";
import { FRIEND, nearColombo, whereAmI } from "@/lib/place";
import { songsFor } from "@/lib/songs";
import type { Place } from "@/lib/types";

/** Name and starting point, for both people. */
export default function MeetForm({
  button,
  busyText,
  note,
  colombo,
  onReady,
}: {
  button: string;
  busyText: string;
  note: string;
  /** The meeting is in Colombo, which anyone can try from far away. */
  colombo?: boolean;
  onReady: (me: { name: string; spot: Place; song: number }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [typing, setTyping] = useState(false);
  const [spot, setSpot] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setName(getPrefs().name), []);

  async function go(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const at = typing ? spot : await whereAmI();
      if (colombo && !typing && !(at && nearColombo(at))) {
        setSpot(FRIEND);
        setTyping(true);
        throw new Error(
          `${at ? "You're not in Colombo" : "We couldn't get your location"}, so you can try it from BMICH. Change it, or tap the button again.`,
        );
      }
      if (!at) {
        setTyping(true);
        throw new Error(
          typing
            ? "Choose your starting point from the list."
            : "We couldn't get your location. Type where you're starting from.",
        );
      }
      // A typical song of yours, for the playlist you'll get.
      const lengths = await songsFor(1200)
        .then(({ songs }) => songs.map((s) => s.seconds).sort((a, b) => a - b))
        .catch(() => []);
      setPrefs({ name: name.trim() });
      await onReady({ name, spot: at, song: lengths[lengths.length >> 1] ?? 210 });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className="stack meet-form" onSubmit={go}>
      <input
        aria-label="Your first name"
        placeholder="Your first name"
        value={name}
        maxLength={30}
        required
        autoComplete="given-name"
        onChange={(e) => setName(e.target.value)}
      />
      {typing ? (
        <PlaceInput
          bare
          label="Starting from"
          placeholder="Starting from"
          value={spot}
          onChange={setSpot}
          onError={setError}
        />
      ) : (
        <button type="button" className="from-row" onClick={() => setTyping(true)}>
          <span className="muted">From</span>
          <span>My location</span>
          <span className="link">Change</span>
        </button>
      )}
      <p className="muted">{note}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={busy}>
        {busy ? busyText : button}
      </button>
    </form>
  );
}
