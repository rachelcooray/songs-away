import type { NextRequest } from "next/server";
import { saveEnv } from "@/lib/env";
import { onThisComputer } from "@/lib/local";

const say = (error: string, status = 400) => Response.json({ error }, { status });

/** Check the Supabase address and secret key, then save them in .env.local. */
export async function POST(req: NextRequest) {
  if (!onThisComputer(req)) return say("Setup only works on your own computer.", 403);
  const body = await req.json().catch(() => null),
    key = String(body?.key ?? "").trim();
  const id = /^(?:https:\/\/)?([a-z0-9]{15,30})(?:\.supabase\.co)?\/?$/.exec(
    String(body?.url ?? "").trim(),
  )?.[1];
  if (!id) return say("That isn't a Supabase project address. It looks like https://abcdefgh.supabase.co");
  if (/^sb_publishable_/.test(key))
    return say("That's the publishable key. Copy the secret key, which starts with sb_secret_.");
  if (!/^(sb_secret_[\w-]{10,200}|eyJ[\w.-]{50,1000})$/.test(key))
    return say("That doesn't look like a secret key. It starts with sb_secret_.");
  const url = `https://${id}.supabase.co`;
  const res = await fetch(`${url}/rest/v1/songs_away?select=id&limit=1`, {
    cache: "no-store",
    headers: { apikey: key, ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }) },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res)
    return say("We couldn't reach that project. Check the address, and that the project isn't paused.", 502);
  if (res.status === 404)
    return say(
      "The key works, but the table isn't there yet. Run database/setup.sql in Supabase's SQL Editor first.",
    );
  if (res.status === 401 || res.status === 403)
    return say("Supabase didn't accept that key for this table. Copy the secret key again.");
  if (!res.ok) return say(`Supabase answered with an error (${res.status}), so nothing was saved.`, 502);
  await saveEnv({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: key });
  return Response.json({ ok: true });
}
