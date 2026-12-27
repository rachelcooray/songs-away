// How the café talks to Songs Away: over the bridge Songs Away shares with every website.
// The address must match allowed_peers in agent-manifest.json. scripts/set-sites.mjs changes both.
import { ActionRegistry } from "./runtime/actions.js";
import { registerRemoteActions } from "./runtime/action-transport.js";

export const SONGS_AWAY = "http://localhost:3000";
const scope = { base: SONGS_AWAY, network: "songs_away" };
let ready = null;

async function connect() {
  const res = await fetch(`${SONGS_AWAY}/agent-manifest.json`, { cache: "no-store" });
  if (!res.ok) throw new Error();
  const registry = new ActionRegistry();
  await registerRemoteActions(registry, scope, await res.json());
  return registry;
}

/** Ask Songs Away one thing. The visitor agrees first: on a card, or by giving us their trip's code. */
export async function askSongsAway(name, args) {
  let registry;
  try {
    registry = await (ready ??= connect());
  } catch {
    ready = null;
    throw new Error("Songs Away isn't answering. Try again in a minute.");
  }
  const action = registry.catalog(scope).find((a) => a.name === name && a.effect === "read");
  if (!action) throw new Error("Songs Away doesn't answer that.");
  const [receipt] = await registry.execute(
    registry.prepare({ kind: "action", action: action.ref, arguments: args }),
    () => true,
    crypto.randomUUID(),
  );
  if (receipt.status !== "succeeded") throw new Error("Songs Away didn't answer. Try again in a minute.");
  return receipt.result;
}
