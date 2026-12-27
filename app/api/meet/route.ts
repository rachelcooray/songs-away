import { fairest, songsFor, waits, type Option } from "@/lib/meet";
import { metresBetween, walkTimes } from "@/lib/ors";
import { isKind, placesNear, type Kind } from "@/lib/osm";
import { handler, UserError } from "@/lib/server";
import { firstName } from "@/lib/share-server";
import { find, remove, save, secret, update } from "@/lib/store";

type Spot = { lat: number; lon: number };
type Person = { name: string; key: string; song: number; spot: Spot | null; pick: number | null };
type Meet = {
  kind: Kind;
  people: Person[];
  options: Option[];
  estimate: boolean;
  agreed: { index: number; at: number } | null;
  expiresAt: number;
};

// Stored locked, for an hour at most. The first person's spot is wiped as soon as the places are found, and the second's is never stored.
const HOUR = 3_600_000,
  FAR = 10_000;

function person(body: Record<string, unknown>): Person {
  const name = firstName(body.name),
    s = body.spot as Partial<Spot> | null,
    song = Number(body.song);
  if (!name) throw new UserError("Add your first name.");
  if (
    !s ||
    !Number.isFinite(s.lat) ||
    !Number.isFinite(s.lon) ||
    Math.abs(s.lat!) > 90 ||
    Math.abs(s.lon!) > 180
  )
    throw new UserError("We need a starting point.");
  return {
    name,
    key: secret(),
    song: song >= 60 && song <= 900 ? song : 210,
    spot: { lat: s.lat!, lon: s.lon! },
    pick: null,
  };
}

/** What one person may see. The other person's spot and key are never included. */
function view(meet: Meet, me: number) {
  const them = 1 - me,
    other = meet.people[them];
  return {
    state: meet.agreed ? "agreed" : other ? "choosing" : "waiting",
    kind: meet.kind,
    me: meet.people[me].name,
    them: other?.name ?? "",
    estimate: meet.estimate,
    options: meet.options.map(({ place, seconds }) => ({
      place,
      mine: { seconds: seconds[me], songs: songsFor(seconds[me], meet.people[me].song) },
      theirs: { seconds: seconds[them], songs: songsFor(seconds[them], other.song) },
    })),
    myPick: meet.people[me].pick,
    theirPick: other?.pick ?? null,
    agreed: meet.agreed && {
      index: meet.agreed.index,
      leaveAt: meet.agreed.at + waits(meet.options[meet.agreed.index].seconds)[me] * 1000,
      meetAt: meet.agreed.at + Math.max(...meet.options[meet.agreed.index].seconds) * 1000,
    },
  };
}

async function findMiddle(kind: Kind, a: Spot, b: Spot) {
  const apart = metresBetween(a, b);
  if (apart > FAR) throw new UserError("You're too far apart to walk to the middle. This works up to 10 km.");
  const middle = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 },
    radius = Math.min(1500, Math.max(500, apart * 0.3));
  let places = await placesNear(kind, middle, radius);
  if (places.length < 3) places = await placesNear(kind, middle, radius * 2);
  if (!places.length)
    throw new UserError("We couldn't find anywhere like that between you. Try something else.");
  const near = places
    .map((p) => ({
      p,
      cost:
        Math.abs(metresBetween(a, p) - metresBetween(b, p)) +
        0.25 * (metresBetween(a, p) + metresBetween(b, p)),
    }))
    .sort((x, y) => x.cost - y.cost)
    .slice(0, 15)
    .map((x) => x.p);
  const { times, source } = await walkTimes([a, b], near),
    options = fairest(near, times);
  if (!options.length)
    throw new UserError("We couldn't find a way for you both to walk there. Try something else.");
  return { options, estimate: source === "estimate" };
}

export const POST = handler("meet", 120, async (body) => {
  if (body.action === "create") {
    if (!isKind(body.kind)) throw new UserError("Choose what you'd like to do.");
    const me = person(body),
      id = await save<Meet>({
        kind: body.kind,
        people: [me],
        options: [],
        estimate: false,
        agreed: null,
        expiresAt: Date.now() + HOUR,
      });
    return { id, key: me.key };
  }
  const id = String(body.id ?? ""),
    meet = await find<Meet>(id),
    over = () => new UserError("This invite has ended. Ask for a new one.", 404);
  if (!meet?.people) throw over();
  if (body.action === "invite")
    return { from: meet.people[0].name, kind: meet.kind, full: meet.people.length > 1 };
  if (body.action === "join") {
    if (meet.people.length > 1) throw new UserError("Someone has already joined this invite.");
    const me = person(body);
    const found = await findMiddle(meet.kind, meet.people[0].spot!, me.spot!);
    const joined = await update<Meet, true>(id, (m) => {
      if (m.people.length > 1) throw new UserError("Someone has already joined this invite.");
      Object.assign(m, found);
      m.people.push(me);
      for (const p of m.people) p.spot = null;
      return true;
    });
    if (!joined) throw over();
    return { key: me.key };
  }
  const me = meet.people.findIndex((p) => p.key === body.key);
  if (me < 0) throw new UserError("That invite isn't yours.", 403);
  if (body.action === "cancel") {
    await remove(id);
    return { ok: true };
  }
  if (body.action === "pick" && !meet.agreed) {
    const index = Number(body.index);
    if (!meet.options[index]) throw new UserError("Choose one of the places.");
    const after = await update<Meet, Meet>(id, (m) => {
      if (!m.agreed) {
        m.people[me].pick = index;
        if (m.people[1 - me].pick === index) m.agreed = { index, at: Date.now() };
      }
      return m;
    });
    if (!after) throw over();
    return view(after, me);
  }
  return view(meet, me);
});
