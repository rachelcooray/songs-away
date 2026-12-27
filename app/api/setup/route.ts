import type { NextRequest } from "next/server";
import { saveEnv } from "@/lib/env";
import { onThisComputer } from "@/lib/local";

export async function POST(req: NextRequest) {
  if (!onThisComputer(req))
    return Response.json({ error: "Setup only works on your own computer." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const key = typeof body?.key === "string" ? body.key.trim() : "";
  if (!/^[A-Za-z0-9+/=_.-]{20,2000}$/.test(key))
    return Response.json(
      { error: "That doesn't look like a key. Copy the whole thing and try again." },
      { status: 400 },
    );

  const query = new URLSearchParams({ api_key: key, text: "Colombo", size: "1" });
  const res = await fetch(`https://api.heigit.org/pelias/v1/autocomplete?${query}`, {
    headers: { Authorization: key },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (res?.status === 401 || res?.status === 403)
    return Response.json(
      { error: "openrouteservice didn't accept that key. Copy it again from your HeiGIT account." },
      { status: 400 },
    );
  if (!res?.ok)
    return Response.json(
      {
        error: `openrouteservice isn't answering${res ? ` (${res.status})` : ""}, so nothing was saved. Try again in a minute.`,
      },
      { status: 502 },
    );

  await saveEnv({ ORS_API_KEY: key });
  return Response.json({ ok: true });
}
