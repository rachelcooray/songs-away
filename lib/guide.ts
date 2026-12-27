"use client";
import { appleLibrary, readyArtists } from "./apple";
import { getPlan, getPrefs, getTrip, post, setMeet, setPlan, setPrefs, setTrip, type Trip } from "./client";
import { pickSongs, swapSong, totalSeconds } from "./picker";
import { askCafe, CAFE, CAFE_PLACE, isCafe } from "./partners";
import { shopCode } from "./share";
import { COLOMBO, findArea, getArea, nearColombo, searchNear } from "./place";
import { understand } from "./basic";
import { songsFor } from "./songs";
import type { Place, Route, Song } from "./types";

export type Shown = { trip: Trip; songs: Song[] };
export type Found = { id: string; name: string; minutes: number };
export type Order = { drink: string; price: string; url: string };

/** Something another website is about to be told, for the visitor to allow. */
export type Consent = { name: string; host: string; text: string };
export type GuideHooks = {
  order: (order: Order) => void;
  places: (found: Found[]) => void;
  status: (text: string) => void;
  show: (shown: Shown | null) => void;
  invite: (id: string) => void;
};

const places = new Map<string, Place>();
let here: Place | null = null;

/** Start the next trip from here. */
export const startFrom = (place: Place) => {
  here = place;
};
if (typeof window !== "undefined")
  addEventListener("area", () => {
    here = null;
  });
const remember = (place: Place) => {
  const old = [...places].find(([, p]) => p.label === place.label && p.lat === place.lat);
  if (old) return old[0];
  const id = `p${places.size + 1}`;
  places.set(id, place);
  return id;
};

const minutes = (s: number) => Math.max(1, Math.round(s / 60));
const no = (reason: string) => ({ ok: false as const, reason });

/** The songs you'd really hear, and how long a typical one is. */
async function music(need: number) {
  const { songs } = await songsFor(need),
    lengths = songs.map((s) => s.seconds).sort((a, b) => a - b);
  return { songs, typical: lengths[lengths.length >> 1] ?? 210 };
}

/** Where the trip starts: a place they named, or where they are. Coordinates stay in the app and never go to the AI. */
async function begin(start?: string): Promise<Place | null> {
  if (start) {
    const found = (await post<{ places: Place[] }>("/api/places", { text: start, near: searchNear() }))
      .places[0];
    if (found) here = found;
    return found ?? null;
  }
  return (here ??= (getArea() ?? (await findArea())).at);
}

const lost = (start?: string) =>
  no(
    start
      ? `Couldn't find a place called ${start}.`
      : "Don't know where they are. Ask for a place name near them to start from.",
  );
const short = (label: string) => label.split(",")[0];

async function put(from: Place, to: Place, route: Route, mode: Trip["mode"], hooks: GuideHooks) {
  const trip: Trip = { from, to, route, mode },
    { songs: pool } = await music(route.seconds),
    songs = pickSongs(pool, route.seconds);
  setTrip(trip);
  setPlan(songs);
  hooks.show({ trip, songs });
  return {
    ok: true,
    destination: short(to.label),
    minutes: minutes(route.seconds),
    songs: songs.length,
    km: Math.round(route.metres / 100) / 10,
    by: mode === "car" ? "drive" : "walk",
    firstSong: songs[0]?.title,
    note: route.source === "live" ? undefined : "The route is approximate.",
  };
}

/** The guide's tools, by name. public/site-actions.js describes them to the AI. */
export function guideActions(hooks: GuideHooks) {
  type Args = {
    name: string;
    kind: string;
    minutes: number;
    start?: string;
    placeId: string;
    mode?: string;
    artists: string[];
    number?: number;
    drink: string;
    around?: string;
  };
  const tools: Record<string, [string, (a: Args) => Promise<object>]> = {
    get_trip: [
      "Looking at your trip",
      async () => {
        const trip = getTrip(),
          songs = getPlan(),
          { apple } = getPrefs();
        return {
          ok: true,
          localTime: new Date().toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" }),
          music: apple
            ? "Downloaded songs from their Apple Music library"
            : "The app's built-in songs, all by one composer",
          trip: trip && {
            destination: short(trip.to.label),
            by: trip.mode === "car" ? "drive" : "walk",
            minutes: minutes(trip.route.seconds),
            songs: songs?.length ?? 0,
            playlist: songs?.map((s) => `${s.title}, ${s.artist}`).slice(0, 40) ?? [],
          },
        };
      },
    ],
    find_place: [
      "Searching the map",
      async ({ name }) => {
        if (isCafe(name))
          return {
            ok: true,
            places: [
              {
                id: remember(CAFE_PLACE),
                name: CAFE_PLACE.label,
                note: "A demo café with its own website and agent.",
              },
            ],
          };
        const found = (
          await post<{ places: Place[] }>("/api/places", { text: name, near: searchNear() })
        ).places.slice(0, 5);
        return found.length
          ? { ok: true, places: found.map((p) => ({ id: remember(p), name: p.label })) }
          : no(`Couldn't find ${name}.`);
      },
    ],
    places_nearby: [
      "Looking nearby",
      async ({ kind, minutes: limit, start }) => {
        const from = await begin(start);
        if (!from) return lost(start);
        const found = await post<{ places: { place: Place; seconds: number }[]; estimate: boolean }>(
          "/api/nearby",
          { from: { lat: from.lat, lon: from.lon }, kind, seconds: Math.min(7200, limit * 60) },
        );
        if (!found.places.length)
          return no(
            `Nothing like that within ${limit} minutes. Suggest a longer walk or a different kind of place.`,
          );
        const list = found.places.map(({ place, seconds }) => ({
          id: remember(place),
          name: place.label,
          minutes: minutes(seconds),
        }));
        hooks.places(list);
        return { ok: true, places: list };
      },
    ],
    plan_trip: [
      "Planning your route",
      async ({ placeId, mode, start }) => {
        const to = places.get(placeId);
        let from = to && (await begin(start)),
          moved = false;
        // The demo café is in Colombo, so from anywhere else the trip starts there too.
        if (to === CAFE_PLACE && from && !nearColombo(from)) {
          from = COLOMBO;
          moved = true;
        }
        if (!to) return no("That id isn't from this chat. Call find_place first.");
        if (!from) return lost(start);
        const by = mode === "drive" ? ("car" as const) : ("walk" as const);
        const planned = await put(
          from,
          to,
          await post<Route>("/api/route", { from, to, mode: by }),
          by,
          hooks,
        );
        return moved
          ? {
              ...planned,
              moved,
              note: `${CAFE.name} is a demo café in Colombo, so this trip starts at ${short(COLOMBO.label)} instead of where they are. Tell them.`,
            }
          : planned;
      },
    ],
    plan_loop: [
      "Drawing a loop",
      async ({ minutes: length, start }) => {
        const from = await begin(start);
        if (!from) return lost(start);
        const route = await post<Route>("/api/loop", {
          from: { lat: from.lat, lon: from.lon },
          seconds: length * 60,
        });
        return put(
          from,
          { ...from, label: from.label === "My location" ? "Back where you started" : from.label },
          route,
          "walk",
          hooks,
        );
      },
    ],
    choose_artists: [
      "Checking your music",
      async ({ artists }) => {
        if (!getPrefs().apple)
          return no(
            "The built-in songs are all by one composer, so artists can't be chosen. They can connect Apple Music in Library.",
          );
        const mine = readyArtists(await appleLibrary()),
          wanted = mine.filter((m) =>
            artists.some(
              (a) => m.toLowerCase().includes(a.toLowerCase()) || a.toLowerCase().includes(m.toLowerCase()),
            ),
          );
        if (!wanted.length)
          return no(`No downloaded songs by them. Downloaded artists: ${mine.slice(0, 10).join(", ")}.`);
        setPrefs({ artists: wanted });
        setPlan(null);
        return {
          ok: true,
          artists: wanted,
          missing: artists.filter((a) => !wanted.some((w) => w.toLowerCase().includes(a.toLowerCase()))),
          note: "Plan the trip again to use them. If they can't fill the trip, other downloads are added.",
        };
      },
    ],
    change_songs: [
      "Changing the songs",
      async ({ number }) => {
        const trip = getTrip(),
          plan = getPlan();
        if (!trip || !plan?.length) return no("There's no trip on screen yet.");
        if (number && number > plan.length) return no(`There are only ${plan.length} songs.`);
        const { songs: pool } = await music(trip.route.seconds),
          next = number
            ? swapSong(plan, number - 1, pool, trip.route.seconds)
            : pickSongs(pool, trip.route.seconds);
        setPlan(next);
        hooks.show({ trip, songs: next });
        return {
          ok: true,
          songs: next.length,
          minutesOfMusic: minutes(totalSeconds(next)),
          changed: number ? next[number - 1].title : "all",
        };
      },
    ],
    order_ahead: [
      `Preparing your order`,
      async ({ drink }) => {
        const trip = getTrip(),
          songs = getPlan();
        if (!trip || !songs?.length || !isCafe(trip.to.label))
          return no(`Plan the trip to ${CAFE.name} first.`);
        if (!cafeAllowed) return no(`They haven't agreed to contact ${CAFE.name}. Ask tinleaf_cafe first.`);
        const { price, drink_id, drink: name } = await askedCafe(drink, trip.route.seconds);
        const code = await shopCode(songs, (await music(trip.route.seconds)).songs, trip.route.seconds);
        hooks.order({ drink: name, price, url: `${CAFE.site}/?drink=${drink_id}&trip=${code}` });
        return {
          ok: true,
          drink: name,
          price,
          next: `Nothing is ordered yet. The button on screen opens ${CAFE.name}, where the visitor places the order.`,
        };
      },
    ],
    start_meet: [
      "Preparing an invite",
      async ({ kind, start, around }) => {
        const from = await begin(start);
        if (!from) return lost(start);
        if (around) {
          // Their agents agree between themselves, so nobody's starting point is stored.
          const area = (await post<{ places: Place[] }>("/api/places", { text: around, near: searchNear() }))
            .places[0];
          if (!area) return no(`Couldn't find a place called ${around}.`);
          const made = await post<{ id: string; key: string }>("/api/talk", {
            action: "create",
            kind,
            name: getPrefs().name.trim() || "A friend",
            area: { label: short(area.label), lat: area.lat, lon: area.lon },
          });
          // Colombo can be tried from anywhere, so someone far away starts from a spot in the city.
          const spot = nearColombo(area) && !nearColombo(from) ? COLOMBO : from;
          setMeet({ ...made, spot });
          hooks.invite(`/talk/${made.id}`);
          return {
            ok: true,
            moved: spot !== from,
            next: `The invite is ready on screen. When the friend opens it, the two agents agree on a place around ${short(area.label)}.${spot !== from ? ` They are far from there, so their walk starts at ${short(spot.label)} instead. Tell them.` : ""}`,
          };
        }
        const { typical } = await music(1200),
          name = getPrefs().name.trim() || "A friend";
        const { id, key } = await post<{ id: string; key: string }>("/api/meet", {
          action: "create",
          kind,
          name,
          song: typical,
          spot: { lat: from.lat, lon: from.lon },
        });
        setMeet({ id, key, spot: from });
        hooks.invite(`/meet/${id}`);
        return { ok: true, next: "The invite is ready on screen. The visitor opens it and sends the link." };
      },
    ],
  };
  return Object.fromEntries(
    Object.entries(tools).map(([name, [status, run]]) => [
      name,
      async (args: Args) => {
        hooks.status(status);
        // A clear reason lets the AI explain, instead of reporting that something may have gone wrong.
        try {
          return JSON.parse(JSON.stringify(await run(args)));
        } catch (e) {
          return no((e as Error).message);
        }
      },
    ]),
  );
}

type CafePlan = {
  ok: boolean;
  reason?: string;
  drink: string;
  drink_id: string;
  price: string;
  minutes_to_make: number;
  start_in_minutes: number;
  ready_on_arrival: boolean;
  extra_wait_minutes: number;
};

/** Whether they let us contact the café. Nothing is sent to it otherwise. */
let cafeAllowed = false,
  cafeAsked = false;
let lastPlan: { key: string; plan: CafePlan } | null = null;

async function askedCafe(drink: string, seconds: number): Promise<CafePlan> {
  const key = `${drink.toLowerCase()} ${minutes(seconds)}`;
  if (lastPlan?.key === key) return lastPlan.plan;
  const plan = await askCafe<CafePlan>("plan_order", { drink, minutes_away: minutes(seconds) });
  if (!plan.ok) throw new Error(plan.reason);
  lastPlan = { key, plan };
  return plan;
}

const n = (count: number) => `${count} ${count === 1 ? "song" : "songs"}`;

/** Answers without an AI, using the same tools. Null when it needs one. */
export async function answerWithoutAI(
  text: string,
  tools: ReturnType<typeof guideActions>,
  consent: (ask: Consent) => Promise<boolean>,
): Promise<string | null> {
  const ask = understand(text);
  if (!ask) return null;
  type Reply = {
    ok: boolean;
    reason?: string;
    songs: number;
    minutes: number;
    by: string;
    destination: string;
    changed: string;
    moved?: boolean;
    places: { id: string; name: string; minutes: number }[];
  };
  const run = async (tool: string, args: object = {}) => {
    const r = (await tools[tool](args as never)) as Reply;
    if (!r.ok)
      throw new Error(
        r.reason === lost().reason
          ? "Where are you starting from? Add it to the end, such as “from Galle Face Green”."
          : r.reason,
      );
    return r;
  };
  // Say so when the trip starts somewhere they didn't choose.
  const where = () =>
    !("start" in ask && ask.start) && getTrip()?.from.label === COLOMBO.label
      ? ` from ${short(COLOMBO.label)}`
      : "";
  const trek = (r: { minutes: number; by: string }) => `a ${r.minutes}-minute ${r.by}`;
  const go = async (to: string, mode: string, start?: string) => {
    const { places } = await run("find_place", { name: to });
    return run("plan_trip", { placeId: places[0].id, mode, start });
  };
  try {
    switch (ask.tool) {
      case "plan": {
        const r = await go(ask.to, ask.mode, ask.start);
        return `${r.destination} is ${trek(r)}${where()}, about ${n(r.songs)}.`;
      }
      case "near": {
        const r = await run("places_nearby", ask);
        return `${r.places.length > 1 ? "These are" : "This is"} within ${ask.minutes} minutes on foot:`;
      }
      case "loop": {
        const r = await run("plan_loop", ask);
        return `Here's a ${r.minutes}-minute loop, about ${n(r.songs)}.`;
      }
      case "songs": {
        const r = await run("change_songs", ask);
        return ask.number
          ? `Number ${ask.number} is now “${r.changed}”.`
          : `Here are ${n(r.songs)}, picked again.`;
      }
      case "meet": {
        const r = await run("start_meet", ask);
        if (!ask.around) return "Your invite is ready. Open it to send the link.";
        const there = r.moved ? ` You're far from there, so you'll start at ${short(COLOMBO.label)}.` : "";
        return `Your invite is ready. When your friend opens it, your agents will find a place in the middle, around ${ask.around}.${there}`;
      }
      case "distance": {
        const r = await post<{ from: string; to: string; songs: number; minutes: number }>("/api/distance", {
          from: ask.from,
          to: ask.to,
          mode: ask.mode,
          near: searchNear(),
        });
        return `${short(r.from)} to ${short(r.to)} is ${trek({ ...r, by: ask.mode })}, about ${n(r.songs)}.`;
      }
      case "order": {
        const r = await go(CAFE.name, ask.mode, ask.start),
          trip = getTrip()!;
        const allowed = await consent({
          name: CAFE.name,
          host: new URL(CAFE.site).host,
          text: `Can a ${ask.drink} be ready for someone ${minutes(trip.route.seconds)} minutes away?`,
        });
        cafeAllowed = allowed;
        const there = r.moved
          ? `${CAFE.name} is a demo café in Colombo, so this trip starts at ${short(COLOMBO.label)}. `
          : "";
        if (!allowed) return `OK, we didn't ask. ${there}${CAFE.name} is ${trek(r)} away.`;
        const plan = await askedCafe(ask.drink, trip.route.seconds);
        await run("order_ahead", { drink: ask.drink });
        return `${there}${CAFE.name} is ${trek(r)} away. A ${plan.drink.toLowerCase()} is ${plan.price}, and they'd start it ${plan.minutes_to_make} minutes before you arrive.`;
      }
    }
  } catch (e) {
    return (e as Error).message;
  }
}

// The hackathon's browser runtime, loaded as plain files so it stays exactly as published.
type Setup = { key: string; router: string; model: string };
export type Provider = { name: string; router: string; model: string; keyUrl: string };
type Engine = {
  modelOverride: string;
  routerOverride: string;
  runTurn(text: string): Promise<{ text: string }>;
  loadTop(): Promise<unknown>;
  resetHistory(): void;
  onConsent: unknown;
};

type Runtime = {
  Engine: new (o: object) => Engine;
  TraceBus: new () => object;
  byok: {
    loadTabByokSetup(): Setup;
    saveTabByokSetup(s: Setup | null): void;
    upsertByokProfile(p: object): void;
    loadByokStore(): { profiles: { id: string }[] };
    deleteByokProfile(id: string): void;
  };
  open: {
    finish(): Promise<{ status: string; message: string } | null>;
    connect(label: string, report: (text: string) => void): Promise<void>;
    isAvailable(): boolean;
  };
  providerFor(key: string): Provider | null;
};

let runtime: Promise<Runtime> | null = null;
const file = (path: string) =>
  import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${location.origin}/runtime/${path}`);
export const loadRuntime = () =>
  (runtime ??= Promise.all([
    file("engine.js"),
    file("trace.js"),
    file("byok.js"),
    file("openrouter-connect.js"),
    file("ui.js"),
  ]).then(([e, t, b, o, u]) => ({
    Engine: e.Engine,
    TraceBus: t.TraceBus,
    byok: b,
    open: o.OpenRouterConnect,
    providerFor: u.providerForApiKey,
  })));

// Free models on OpenRouter get busy. When one does, move to the next free one. Never moves to a paid model.
const FREE = [
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
  "particle-ai/particle-1:free",
  "google/gemma-4-31b-it:free",
];

const busy = (e: unknown) => {
  const s = (e as { status?: number }).status ?? +(/HTTP (\d+)/.exec((e as Error).message)?.[1] ?? 0);
  return s === 404 || s === 429 || s >= 500;
};

/** What the app already knows, so the AI doesn't spend steps looking it up. */
export function brief(question: string): string {
  const trip = getTrip();
  if (understand(question)?.tool !== "order" || !trip || !isCafe(trip.to.label)) return question;
  return `${question}\n[From the app: the trip is already planned, ${minutes(trip.route.seconds)} minutes to ${CAFE.name}. Ask tinleaf_cafe now. The order button will show by itself.]`;
}

/** The café's agent has answered, so the visitor should see the button to order, even if the AI forgot to show it. */
export async function showOrder(
  tools: ReturnType<typeof guideActions>,
  question: string,
): Promise<Shown | null> {
  const want = understand(question),
    trip = getTrip(),
    songs = getPlan();
  if (!cafeAsked || want?.tool !== "order" || !trip || !songs?.length || !isCafe(trip.to.label)) return null;
  await tools.order_ahead({ drink: want.drink } as never);
  return { trip, songs };
}

export async function askGuide(engine: Engine, question: string, untouched: () => boolean): Promise<string> {
  cafeAsked = false;
  for (let tries = 0; ; tries++) {
    try {
      return (await engine.runTurn(question)).text;
    } catch (e) {
      const at = FREE.indexOf(engine.modelOverride);
      if (at < 0 || !/openrouter\.ai/.test(engine.routerOverride) || !busy(e) || !untouched()) throw e;
      if (tries >= FREE.length - 1)
        throw new Error(
          "The free AI models are all busy. Try again in a minute, or add a different AI in settings.",
        );
      engine.modelOverride = FREE[(at + 1) % FREE.length];
      console.info("Guide: model busy, trying", engine.modelOverride);
    }
  }
}

/** Free plans allow so much a minute for each model. When one is full, move to the next model the same free key can use. When all are, wait as long as we're told, for up to three minutes in all. */
const SLOW = /(?:try again|retry) in (?:(\d+)m)?\s*([\d.]+)(ms|s)/i;
const SAME_KEY: Record<string, string[]> = {
  "api.groq.com": ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
  "generativelanguage.googleapis.com": ["models/gemini-3.8-flash", "models/gemini-3.5-flash-lite"],
};

/** The job is done, so the agent needn't think about it any more. */
let finished: (() => boolean) | null = null;
export const stopWhen = (done: (() => boolean) | null) => {
  finished = done;
};

/** These jobs are small, so a short think is enough. */
const quick = (model: string) => (model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {});

function waitWhenBusy(router: string) {
  const w = window as Window & { __patient?: Set<string> };
  if (w.__patient) {
    w.__patient.add(router);
    return;
  }
  const routers = (w.__patient = new Set([router])),
    send = window.fetch.bind(window),
    full = new Map<string, number>();
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input),
      stop = Date.now() + 180_000;
    if (
      typeof init?.body !== "string" ||
      ![...routers].some((r) => url === `${r.replace(/\/$/, "")}/chat/completions`)
    )
      return send(input, init);
    const body = JSON.parse(init.body) as { model: string },
      list = SAME_KEY[new URL(url).hostname],
      first = body.model,
      models = list?.includes(first) ? [first, ...list.filter((m) => m !== first)] : [first];
    if (finished?.()) throw new DOMException("Finished", "AbortError");
    for (;;) {
      const model = models.reduce((best, m) =>
        ((full.get(m) ?? 0) < Date.now() && (full.get(best) ?? 0) >= Date.now()) ||
        ((full.get(m) ?? 0) < (full.get(best) ?? 0) && (full.get(best) ?? 0) >= Date.now())
          ? m
          : best,
      );
      const wait = (full.get(model) ?? 0) - Date.now();
      if (wait > 0) {
        console.info(`Your AI asked us to wait ${Math.round(wait / 1000)} seconds.`);
        await new Promise((done) => setTimeout(done, wait));
        init.signal?.throwIfAborted();
      }
      const res = await send(
        input,
        !list ? init : { ...init, body: JSON.stringify({ ...body, model, ...quick(model) }) },
      );
      if (res.status !== 429 && !(res.status === 404 && model !== first)) return res; // A spare model may be gone, so go back.
      const told = SLOW.exec(
        await res
          .clone()
          .text()
          .catch(() => ""),
      );
      full.set(
        model,
        Date.now() +
          (told
            ? (told[3] === "ms" ? +told[2] : (+(told[1] ?? 0) * 60 + +told[2]) * 1000) +
              300 +
              Math.random() * 900
            : 3_600_000),
      );
      const next = Math.min(...models.map((m) => full.get(m) ?? 0)); // A daily limit has a long wait, so it isn't retried.
      if (next - Date.now() > 65_000 || next > stop) return res;
    }
  };
}

/** Where the Ask card appears. The agent outlives the screen that made it, so each screen says so again. */
export function askOn(engine: Engine, consent: (ask: Consent) => Promise<boolean>) {
  engine.onConsent = async (ask: { peerLabel: string; peerOrigin: string; requestText: string }) => {
    const yes = await consent({ name: ask.peerLabel, host: ask.peerOrigin, text: ask.requestText });
    if (ask.peerLabel === CAFE.name) cafeAllowed = cafeAsked = yes;
    return yes ? "allow" : "decline";
  };
}

export async function startEngine(setup: Setup, consent: (ask: Consent) => Promise<boolean>, folder = "") {
  const { Engine, TraceBus } = await loadRuntime();
  waitWhenBusy(setup.router);
  const engine = new Engine({
    originUrl: `${location.origin}${folder}`,
    trace: new TraceBus(),
    sandboxWorkerUrl: "/runtime/sandbox-worker.js",
    byokKey: setup.key,
    routerOverride: setup.router,
    modelOverride: setup.model,
  });
  askOn(engine, consent);
  await engine.loadTop();
  // Friends' agents say short things, so they use the smaller model and leave the bigger one for the guide.
  const small: Record<string, string> = {
    "openai/gpt-oss-120b": "openai/gpt-oss-20b",
    "models/gemini-3.8-flash": "models/gemini-3.5-flash-lite",
  };
  if (folder && /api\.groq\.com|generativelanguage/.test(setup.router))
    engine.modelOverride = small[setup.model] ?? setup.model;
  if (FREE.includes(setup.model)) engine.modelOverride = FREE[0]; // The quickest one when we compared them.
  return engine;
}
