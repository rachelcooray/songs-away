import { CAFE_PLACE } from "@/lib/cafe";
import { metresBetween, readNear } from "@/lib/ors";
import { isKind, placesNear, type Kind } from "@/lib/osm";
import { handler, UserError } from "@/lib/server";
import { firstName } from "@/lib/share-server";
import { find, remove, save, secret, update } from "@/lib/store";
import type { Place } from "@/lib/types";

/*
 * Two people's agents agree on a place here. Each agent runs in its own person's browser and works out
 * their walks there. Only these messages pass through: which places are close enough, a suggestion and a
 * yes or no. Nobody's starting point is ever sent here.
 */
type Line = {
  who: 0 | 1;
  type: "ask" | "answer" | "propose" | "reply" | "none";
  minutes?: number;
  ids?: number[];
  id?: number;
  yes?: boolean;
  text: string;
};

type Talk = {
  kind: Kind;
  area: string;
  places: Place[];
  people: { name: string; key: string }[];
  log: Line[];
  agreed: number | null;
  over?: boolean;
  expiresAt: number;
};

const HOUR = 3_600_000;

export const POST = handler("talk", 240, async (body) => {
  if (body.action === "create") {
    const name = firstName(body.name),
      at = readNear(body.area),
      area = String((body.area as { label?: unknown } | null)?.label ?? "").slice(0, 100);
    if (!name) throw new UserError("Add your first name.");
    if (!isKind(body.kind)) throw new UserError("Choose what you'd like to do.");
    if (!at || !area) throw new UserError("Name a place to meet around.");
    let near = await placesNear(body.kind, at, 700);
    if (near.length < 4) near = await placesNear(body.kind, at, 1500);
    near = near
      .map((p) => ({ p, d: metresBetween(at, p) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 7)
      .map((x) => x.p);
    // The demo café joins in around Independence Square, because it has a website with an agent of its own.
    if (body.kind === "coffee" && metresBetween(at, CAFE_PLACE) < 1200)
      near = [...near.slice(0, 6), CAFE_PLACE];
    if (near.length < 2)
      throw new UserError(`We couldn't find enough places around ${area}. Try somewhere busier.`);
    const key = secret(),
      id = await save<Talk>({
        kind: body.kind,
        area,
        places: near,
        people: [{ name, key }],
        log: [],
        agreed: null,
        expiresAt: Date.now() + HOUR,
      });
    return { id, key };
  }
  const id = String(body.id ?? ""),
    over = () => new UserError("This invite has ended. Ask for a new one.", 404),
    talk = await find<Talk>(id);
  if (!talk?.log) throw over();
  if (body.action === "invite")
    return {
      from: talk.people[0].name,
      kind: talk.kind,
      area: talk.area,
      full: talk.people.length > 1,
      colombo: metresBetween(talk.places[0], CAFE_PLACE) < 25_000,
    };
  if (body.action === "join") {
    const name = firstName(body.name),
      key = secret();
    if (!name) throw new UserError("Add your first name.");
    if (
      !(await update<Talk, true>(id, (t) => {
        if (t.people.length > 1) throw new UserError("Someone has already joined this invite.");
        t.people.push({ name, key });
        return true;
      }))
    )
      throw over();
    return { key };
  }
  const me = talk.people.findIndex((p) => p.key === body.key) as 0 | 1 | -1;
  if (me < 0) throw new UserError("That invite isn't yours.", 403);
  if (body.action === "cancel") {
    await remove(id);
    return { ok: true };
  }
  const show = (t: Talk) => ({
    kind: t.kind,
    area: t.area,
    places: t.places,
    names: t.people.map((p) => p.name),
    me,
    log: t.log,
    agreed: t.agreed,
    over: !!t.over,
  });
  if (body.action !== "say") return show(talk);

  const after = await update<Talk, Talk>(id, (t) => {
    const last = t.log.at(-1),
      known = (n: unknown) => Number.isInteger(n) && !!t.places[n as number];
    if (t.agreed !== null || t.over || t.log.length >= 40) throw new UserError("This talk is finished.");
    // The person who invited asks and suggests. The friend answers.
    if (t.people.length < 2 || (last ? last.who : 1) === me)
      throw new UserError("It's the other agent's turn.");
    const text = String(body.text ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 240),
      minutes = Number(body.minutes),
      ids = Array.isArray(body.ids) ? [...new Set(body.ids)] : [];
    if (
      me === 0 &&
      body.type === "ask" &&
      Number.isInteger(minutes) &&
      minutes >= 5 &&
      minutes <= 20 &&
      minutes % 5 === 0
    )
      t.log.push({ who: 0, type: "ask", minutes, text });
    else if (me === 1 && body.type === "answer" && last?.type === "ask" && ids.every(known))
      t.log.push({ who: 1, type: "answer", minutes: last.minutes, ids: ids as number[], text });
    else if (me === 0 && body.type === "propose" && known(body.id_))
      t.log.push({ who: 0, type: "propose", id: Number(body.id_), text });
    else if (me === 1 && body.type === "reply" && last?.type === "propose") {
      t.log.push({ who: 1, type: "reply", id: last.id, yes: body.yes === true, text });
      if (body.yes === true) t.agreed = last.id!;
    } else if (me === 0 && body.type === "none" && last) {
      t.log.push({ who: 0, type: "none", text });
      t.over = true;
    } else throw new UserError("That message doesn't fit here.");
    return t;
  });
  if (!after) throw over();
  return show(after);
});
