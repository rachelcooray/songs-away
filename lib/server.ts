import type { NextRequest } from "next/server";

/** A problem we can explain to the person using the app. */
export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const hits = new Map<string, { count: number; reset: number }>();

/** Simple per-person limit, so one visitor cannot use up the free quota. Resets when the server restarts. */
function limit(req: NextRequest, name: string, perMinute: number) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  const key = `${name}:${req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local"}`;
  const hit = hits.get(key);
  if (!hit || hit.reset < now) hits.set(key, { count: 1, reset: now + 60_000 });
  else if (++hit.count > perMinute)
    throw new UserError("That's a lot of requests. Wait a minute and try again.", 429);
}

export function handler(
  name: string,
  perMinute: number,
  run: (body: Record<string, unknown>) => Promise<unknown>,
) {
  return async (req: NextRequest) => {
    try {
      limit(req, name, perMinute);
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") throw new UserError("Something was missing from that request.");
      return Response.json(await run(body));
    } catch (error) {
      if (error instanceof UserError)
        return Response.json({ error: error.message }, { status: error.status });
      console.error(`[${name}]`, error);
      return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
    }
  };
}
