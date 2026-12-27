"use client";
import { useEffect, useState } from "react";
import type { Place } from "./types";

/** Where you are now, or null if the browser can't or won't say. */
export const whereAmI = () =>
  new Promise<Place | null>((done) => {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => done({ label: "My location", lat: coords.latitude, lon: coords.longitude }),
      () => done(null),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  });

/** Everyone who doesn't share a location starts here, a short walk from Independence Square and the demo café. */
export const COLOMBO: Place = { label: "Nelum Pokuna Theatre, Colombo", lat: 6.9108, lon: 79.86313 };

/** Where a friend can start when they try an invite from far away, a short walk on the other side. */
export const FRIEND: Place = { label: "BMICH, Colombo", lat: 6.90181, lon: 79.87271 };

/** "here": near Colombo. "away": somewhere else in the world. "colombo": we don't know, so we show Colombo. */
export type Area = { at: Place; how: "here" | "away" | "colombo" };
const metres = (a: Place, b: Place) =>
  Math.hypot((b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 360) * Math.PI), b.lat - a.lat) * 111_195;
export const nearColombo = (at: Place) => metres(at, COLOMBO) < 25_000;

// Forgotten when the tab closes, like the trip.
let area: Area | null = null;

function keep(next: Area) {
  area = next;
  try {
    sessionStorage.setItem("area", next.how);
  } catch {
    /* private mode */
  }
  dispatchEvent(new Event("area"));
  return next;
}

export const getArea = () => area;

/** Ask the browser where you are. If it can't say, use Colombo. */
export async function findArea(): Promise<Area> {
  const at = await whereAmI();
  return keep(at ? { at, how: nearColombo(at) ? "here" : "away" } : { at: COLOMBO, how: "colombo" });
}

export const startInColombo = () => keep({ at: COLOMBO, how: "colombo" });

/** Roughly where to search first, about 1 km across. Undefined means Colombo. */
export const searchNear = () =>
  area && area.how !== "colombo"
    ? { lat: Math.round(area.at.lat * 100) / 100, lon: Math.round(area.at.lon * 100) / 100 }
    : undefined;

/** The area, and whether we still need to ask. */
export function useArea() {
  const [state, setState] = useState<{ area: Area | null; ask: boolean }>({ area, ask: false });
  useEffect(() => {
    const changed = () => setState({ area, ask: false });
    addEventListener("area", changed);
    (async () => {
      if (area) return changed();
      let before = "";
      try {
        before = sessionStorage.getItem("area") ?? "";
      } catch {
        /* private mode */
      }
      if (before === "colombo") return void startInColombo();
      const allowed = await navigator.permissions?.query({ name: "geolocation" }).then(
        (p) => p.state,
        () => "prompt",
      );
      if (allowed === "granted" || before) await findArea();
      else if (allowed === "denied") startInColombo();
      else setState({ area: null, ask: true });
    })();
    return () => removeEventListener("area", changed);
  }, []);
  return state;
}
