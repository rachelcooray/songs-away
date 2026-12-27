"use client";
import { useState } from "react";
import { findArea, startInColombo, type useArea } from "@/lib/place";

/** Asks before the browser does, then says so whenever we're showing Colombo instead. */
export default function Where({ area, ask }: ReturnType<typeof useArea>) {
  const [busy, setBusy] = useState(false),
    [tried, setTried] = useState(false);
  const find = async () => {
    setBusy(true);
    await findArea();
    setBusy(false);
    setTried(true);
  };
  if (ask)
    return (
      <section className="where" aria-label="Your location">
        <b>See what&apos;s near you</b>
        <p>Songs Away uses your location to plan trips from where you are. Or try it in Colombo.</p>
        <div className="two">
          <button type="button" className="button plain" disabled={busy} onClick={startInColombo}>
            Try Colombo
          </button>
          <button type="button" className="button" disabled={busy} onClick={find}>
            {busy ? "Finding you…" : "Use My Location"}
          </button>
        </div>
      </section>
    );
  if (area?.how !== "colombo") return null;
  return (
    <p className="note where-note" role="status">
      <span>
        {tried ? "We couldn't find you, so here's Colombo." : "You're exploring Colombo."} Type any start or
        destination.
      </span>
      <button type="button" className="link" disabled={busy} onClick={find}>
        {busy ? "Finding you…" : "Use My Location"}
      </button>
    </p>
  );
}
