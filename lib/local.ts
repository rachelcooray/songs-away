import type { NextRequest } from "next/server";

/** True only for `npm run dev`, on this computer, called from this app's own page. */
export function onThisComputer(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  return (
    process.env.NODE_ENV === "development" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    req.headers.get("origin") === `http://${host}`
  );
}
