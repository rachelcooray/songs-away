// Understands everyday requests without an AI, so the guide works for everyone straight away.
export type Ask =
  | { tool: "plan"; to: string; start?: string; mode: "walk" | "drive" }
  | { tool: "distance"; from: string; to: string; mode: "walk" | "drive" }
  | { tool: "near"; kind: string; minutes: number; start?: string }
  | { tool: "loop"; minutes: number; start?: string }
  | { tool: "songs"; number?: number }
  | { tool: "meet"; kind: string; start?: string; around?: string }
  | { tool: "order"; drink: string; start?: string; mode: "walk" | "drive" };

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

const ORDER = [
  "",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];

const KINDS: [RegExp, string][] = [
  [/coffee|caf[eé]|tea\b/i, "coffee"],
  [/food|eat|lunch|dinner|breakfast|restaurant/i, "food"],
  [/\bpark|garden|green space/i, "park"],
  [/sight|museum|gallery|view|see something/i, "sight"],
];

const DRINKS = [
  "flat white",
  "long black",
  "iced milk coffee",
  "iced coffee",
  "ginger plain tea",
  "ginger tea",
  "fresh lime juice",
  "lime juice",
];

const TENS: Record<string, number> = {
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  "forty-five": 45,
  sixty: 60,
};

const NUMBER = `(\\d{1,3}|forty-five|${[...WORDS.slice(1), ...Object.keys(TENS)].join("|")})`;
const count = (word: string) =>
  /^\d/.test(word) ? +word : (TENS[word.toLowerCase()] ?? WORDS.indexOf(word.toLowerCase()));
const tidy = (place: string) =>
  place
    .replace(/[?.!]+\s*$/, "")
    .replace(/\b(please|by car|on foot|walking|driving)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .trim();

export function understand(text: string): Ask | null {
  const t = text.trim().replace(/\s+/g, " "),
    mode = /\bdriv|\bcar\b/i.test(t) ? ("drive" as const) : ("walk" as const);
  const from = /\b(?:starting )?from (.+?)(?=(?: to |$|[?.!]))/i.exec(t),
    start = from ? tidy(from[1]) : undefined;
  const kind = KINDS.find(([test]) => test.test(t))?.[1],
    number = new RegExp(`\\b${NUMBER}[- ](min(?:ute)?|song)s?\\b`, "i").exec(t);
  // Someone may still ask in songs. A typical one is three and a half minutes.
  const long = number
    ? count(number[1]) * (/^song/i.test(number[2]) ? 3.5 : 1)
    : /\bhalf an hour\b/i.test(t)
      ? 30
      : /\b(?:an|one|1) hour\b/i.test(t)
        ? 60
        : null;
  const minutes =
    long === null
      ? null
      : Math.min(kind && !/\bloop\b|back/i.test(t) ? 20 : 120, Math.max(5, Math.round(long)));

  if (/tin ?leaf/i.test(t) || /\bready\b.*\b(arrive|get there|walk in)/i.test(t)) {
    const drink = DRINKS.find((d) => t.toLowerCase().includes(d));
    if (drink || /ready|order|coffee|drink/i.test(t))
      return { tool: "order", drink: drink ?? "flat white", start, mode };
  }
  const nth =
    /\b(?:change|swap|replace|skip)\b.*?\b(?:(\d{1,2})(?:st|nd|rd|th)?|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth))\b/i.exec(
      t,
    );
  if (nth && /song|one|track/i.test(t))
    return { tool: "songs", number: nth[1] ? +nth[1] : ORDER.indexOf(nth[2].toLowerCase()) };
  if (/\b(different|new|other|change|swap|shuffle)\b.*\bsongs?\b/i.test(t)) return { tool: "songs" };
  if (/\bmeet(ing)?\b/i.test(t) && !/before my meeting|my meeting/i.test(t)) {
    const around = /\b(?:near|around|close to|by) (.+?)(?=(?:,? from |$|[?.!]))/i.exec(t);
    return { tool: "meet", kind: kind ?? "coffee", start, ...(around && { around: tidy(around[1]) }) };
  }
  if (/\bloop\b|ends? (?:back|up)? ?(?:here|where)|back (?:here|home|again)|round trip/i.test(t))
    return { tool: "loop", minutes: minutes ?? 20, start };
  const apart = /\bfrom (.+?) to (.+)$/i.exec(t);
  if (apart && /how (many|far|long)/i.test(t))
    return { tool: "distance", from: tidy(apart[1]), to: tidy(apart[2]), mode };
  if (kind && (minutes || /near|close|around|find/i.test(t)))
    return { tool: "near", kind, minutes: minutes ?? 15, start };
  const go =
    /\b(?:take me to|get me to|go to|going to|walk to|walk me to|drive to|drive me to|directions to|plan (?:a |my )?(?:trip|walk|drive|route) to|how (?:many songs|many minutes|far|long)(?: away)? (?:is|to)(?: it to| the walk to)?)\s+(.+)$/i.exec(
      t,
    ) ?? (apart ? [t, apart[2]] : null);
  if (go) {
    const to = tidy(go[1].replace(/\bfrom .+$/i, ""));
    if (to.length > 1) return { tool: "plan", to, start, mode };
  }
  return null;
}
