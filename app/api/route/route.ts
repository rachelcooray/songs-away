import { longerRoute, tripRoute } from "@/lib/ors";
import { handler, UserError } from "@/lib/server";
import type { Place } from "@/lib/types";

function place(value: unknown): Place {
  const p = value as Partial<Place> | null;
  if (
    !p ||
    !Number.isFinite(p.lat) ||
    !Number.isFinite(p.lon) ||
    Math.abs(p.lat!) > 90 ||
    Math.abs(p.lon!) > 180
  )
    throw new UserError("Pick both places from the list.");
  return { label: "", lat: p.lat!, lon: p.lon! };
}

export const POST = handler("route", 15, async ({ from, to, mode, longer }) =>
  Number(longer) >= 60 && Number(longer) <= 1200 && mode !== "car"
    ? longerRoute(place(from), place(to), Number(longer))
    : tripRoute(place(from), place(to), mode === "car" ? "car" : "walk"),
);
