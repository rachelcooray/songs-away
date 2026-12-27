"use client";
import { CAFE } from "./cafe";

export { CAFE, CAFE_PLACE, isCafe } from "./cafe";

type Action = { name: string; ref: string; effect: string };
type Registry = {
  catalog(scope: object): Action[];
  prepare(call: object): unknown;
  execute(
    plan: unknown,
    confirm: () => boolean,
    id: string,
  ): Promise<{ status: string; result?: unknown; error?: string }[]>;
};

const file = (path: string) =>
  import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${location.origin}/runtime/${path}`);

/** Ask the café's website one thing, over the same bridge its agent shares with every site. Call this only after the visitor agrees. */
export async function askCafe<T>(name: string, args: object): Promise<T> {
  const [{ ActionRegistry }, { registerRemoteActions }] = await Promise.all([
    file("actions.js"),
    file("action-transport.js"),
  ]);
  const manifest = await fetch(`${CAFE.site}/agent-manifest.json`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .catch(() => {
      throw new Error(`${CAFE.name}'s website isn't answering. Try again in a minute.`);
    });
  const registry: Registry = new ActionRegistry(),
    scope = { base: CAFE.site, network: CAFE.network };
  await registerRemoteActions(registry, scope, manifest);
  const action = registry.catalog(scope).find((a) => a.name === name && a.effect === "read");
  if (!action) throw new Error(`${CAFE.name} doesn't answer that.`);
  const [receipt] = await registry.execute(
    registry.prepare({ kind: "action", action: action.ref, arguments: args }),
    () => true,
    crypto.randomUUID(),
  );
  if (receipt.status !== "succeeded") throw new Error(`${CAFE.name} didn't answer. Try again in a minute.`);
  return receipt.result as T;
}
