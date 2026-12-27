"use client";
import { CAFE_PLACE } from "./cafe";
import { post } from "./client";
import type { Place } from "./types";

export type Line = {
  who: 0 | 1;
  type: "ask" | "answer" | "propose" | "reply" | "none";
  minutes?: number;
  ids?: number[];
  id?: number;
  yes?: boolean;
  text: string;
};

export type Talk = {
  kind: string;
  area: string;
  places: Place[];
  names: string[];
  me: 0 | 1;
  log: Line[];
  agreed: number | null;
  /** Nowhere was close enough to both. */
  over: boolean;
};

export type MyTalk = { id: string; key: string; spot: Place };
const short = (p: Place) => p.label.split(",")[0];

/** Agents ask in steps of five minutes, so an exact walk is never given away. */
const STEP = 5;

/** Nobody is asked to walk further than this. */
export const LONGEST = 20;

/** Use the AI's own words only when they're short and say nothing the app hasn't checked. Otherwise the app says it plainly. */
const own = (words: string, plain: string, fits: (w: string) => boolean) => {
  const w = words.trim();
  return w && w.length <= 90 && !/[:;\n]/.test(w) && fits(w) ? w : plain;
};

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One person's side of the talk. Their walks, in minutes, are worked out here and stay here. */
export class Side {
  talk!: Talk;
  walks: (number | null)[] = [];
  onChange: (talk: Talk) => void = () => {};
  stopped = false;
  constructor(readonly mine: MyTalk) {}
  private async call(body: object) {
    this.talk = await post<Talk>("/api/talk", { id: this.mine.id, key: this.mine.key, ...body });
    this.onChange(this.talk);
    return this.talk;
  }
  look = () => this.call({ action: "look" });
  async measure() {
    if (this.walks.length) return;
    const { seconds } = await post<{ seconds: (number | null)[] }>("/api/walks", {
      from: { lat: this.mine.spot.lat, lon: this.mine.spot.lon },
      places: this.talk.places.map(({ lat, lon }) => ({ lat, lon })),
    });
    this.walks = seconds.map((s) => (s === null ? null : Math.max(1, Math.round(s / 60))));
  }
  within = (limit: number) => this.walks.flatMap((n, i) => (n !== null && n <= limit ? [i] : []));
  names = (ids: number[]) => ids.map((i) => short(this.talk.places[i]));
  find = (name: string) => {
    const want = name.toLowerCase().trim();
    return this.talk.places.findIndex(
      (p) =>
        short(p).toLowerCase() === want ||
        p.label.toLowerCase().includes(want) ||
        want.includes(short(p).toLowerCase()),
    );
  };
  takesOrders = (i: number) => this.talk.places[i].label === CAFE_PLACE.label;
  /** Wait for the other agent. */
  async heard(count: number) {
    for (const until = Date.now() + 200_000; Date.now() < until && !this.stopped; await pause(900))
      if ((await this.look()).log.length > count) return this.talk.log.at(-1)!;
    throw new Error("The other phone stopped answering.");
  }

  // ---- What the inviting agent can do
  async ask(limit: number, text = "") {
    await this.measure();
    if (this.talk.log.length % 2) throw new Error("Wait for the other agent.");
    const at = this.talk.log.length + 1;
    await this.call({
      action: "say",
      type: "ask",
      minutes: limit,
      text: own(
        text,
        `Which of these are within a ${limit}-minute walk for you?`,
        (w) => /walk/i.test(w) && /which|what/i.test(w) && (w.match(/\d+/g) ?? []).join() === String(limit),
      ),
    });
    const answer = await this.heard(at),
      mine = this.within(limit),
      both = mine.filter((i) => answer.ids!.includes(i));
    return {
      limit,
      fits_your_person: this.names(mine),
      fits_friend: this.names(answer.ids!),
      fits_both: this.names(both),
      can_order_ahead: this.names(both.filter(this.takesOrders)),
    };
  }
  async propose(id: number, text = "") {
    const at = this.talk.log.length + 1;
    await this.call({
      action: "say",
      type: "propose",
      id_: id,
      text: own(
        text,
        `${short(this.talk.places[id])} is in the middle. Shall we?`,
        (w) => w.includes(short(this.talk.places[id])) && !/\d/.test(w),
      ),
    });
    return { place: short(this.talk.places[id]), agreed: (await this.heard(at)).yes === true };
  }
  // ---- What the friend's agent can do
  async answer(text = "") {
    await this.measure();
    const last = this.talk.log.at(-1)!,
      ids = this.within(last.minutes!);
    await this.call({
      action: "say",
      type: "answer",
      ids,
      text: own(
        text,
        ids.length === this.talk.places.length
          ? "All of them."
          : ids.length > 1
            ? "These ones."
            : ids.length
              ? "Just this one."
              : "None of them.",
        (w) =>
          w.length <= 60 &&
          !/,|\band\b/.test(w) &&
          !!ids.length &&
          (w.match(/\d+/g) ?? []).every((d) => +d === last.minutes),
      ),
    });
    return { sent: this.names(ids) };
  }
  async reply(yes: boolean, text = "") {
    await this.call({
      action: "say",
      type: "reply",
      yes,
      text: own(text, yes ? "Yes, see you there." : "Not that one, sorry.", (w) => !/\d/.test(w)),
    });
    return { sent: yes ? "yes" : "no" };
  }
  /** Is a suggestion one we already said was close enough? */
  said = (id: number) => this.talk.log.some((l) => l.type === "answer" && l.ids!.includes(id));

  /** The shortest walk worth asking about: any less and nothing fits this person. */
  first = () => Math.min(LONGEST, Math.ceil(Math.min(...this.walks.map((n) => n ?? 120)) / STEP) * STEP);
  /** Finish without an AI: ask for five more minutes each time. The first place that fits both is the one in the middle, because the longer walk is as short as it can be. */
  async settle() {
    await this.measure();
    const asked = this.talk.log.filter((l) => l.type === "ask").map((l) => l.minutes!);
    for (
      let limit = asked.length ? asked.at(-1)! : this.first();
      limit <= LONGEST && !this.stopped;
      limit += STEP
    ) {
      const known = this.talk.log.find((l) => l.type === "answer" && l.minutes === limit);
      const theirs = known ? known.ids! : (await this.ask(limit), this.talk.log.at(-1)!.ids!),
        both = this.within(limit).filter((i) => theirs.includes(i));
      if (!both.length) continue;
      const id =
        both.find(this.takesOrders) ?? both.reduce((a, b) => (this.walks[a]! <= this.walks[b]! ? a : b));
      if ((await this.propose(id)).agreed) return;
    }
    if (!this.stopped)
      await this.call({
        action: "say",
        type: "none",
        text: `Nowhere is within a ${LONGEST}-minute walk for us both.`,
      });
  }
  async respond() {
    const last = this.talk.log.at(-1)!;
    return last.type === "ask" ? this.answer() : this.reply(this.said(last.id!));
  }
}

/** The companion agent's tools. public/companion/site-actions.js describes them to the AI. */
export const companionActions = (side: Side) => {
  type Args = { minutes: number; place: string; message: string; yes: boolean };
  const safe = (run: (a: Args) => Promise<object>) => async (a: Args) => {
    try {
      return JSON.parse(JSON.stringify({ ok: true, ...(await run(a)) }));
    } catch (e) {
      return { ok: false, reason: (e as Error).message };
    }
  };
  return {
    my_walks: safe(async () => {
      await side.measure();
      return {
        ask_first: side.first(),
        places: side.talk.places.map((p, i) => ({
          name: short(p),
          minutes_from_your_person: side.walks[i],
          can_order_ahead: side.takesOrders(i),
        })),
      };
    }),
    ask_friend: safe(({ minutes, message }) => side.ask(minutes, message)),
    propose_place: safe(async ({ place, message }) => {
      const id = side.find(place);
      if (id < 0) throw new Error("That isn't one of the places.");
      if (!side.said(id)) throw new Error("The friend's agent hasn't said that one is close enough.");
      if (!side.within(side.talk.log.filter((l) => l.type === "ask").at(-1)!.minutes!).includes(id))
        throw new Error("That one is too far for your person. Choose from fits_both.");
      return side.propose(id, message);
    }),
    answer_friend: safe(({ message }) => side.answer(message)),
    reply_friend: safe(({ yes, message }) =>
      side.reply(yes && side.said(side.talk.log.at(-1)!.id!), message),
    ),
  };
};
