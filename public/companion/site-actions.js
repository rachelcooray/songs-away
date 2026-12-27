// The companion's tools. Each runs in its own person's browser (lib/talk.ts). None of them can say where that person is.
const run = (name) => (args) =>
  globalThis.companionActions?.[name]?.(args) ?? { ok: false, reason: "Open the invite to use this." };
const make = (name, effect, description, properties = {}, required = []) => ({
  name,
  effect,
  description,
  inputSchema: { type: "object", additionalProperties: false, properties, required },
  execute: run(name),
});

const message = {
  type: "string",
  minLength: 2,
  maxLength: 200,
  description:
    "What the other agent and both people read. One short friendly sentence, under 60 characters. Never name places other than the one you suggest. Never your person's walks, start or area.",
};

export const registerActions = (actions) =>
  [
    make(
      "my_walks",
      "read",
      "The places being considered, and how many minutes each is from your person on foot. ask_first is the number of minutes to start with. Private: never repeat these numbers to the other agent.",
    ),
    make(
      "ask_friend",
      "read",
      "Ask the friend's agent which places are within this many minutes' walk of them. Waits for the answer, and returns the places that fit both.",
      {
        minutes: {
          type: "integer",
          minimum: 5,
          maximum: 20,
          description: "The limit to ask about, in steps of 5. The same limit applies to your person.",
        },
        message,
      },
      ["minutes", "message"],
    ),
    make(
      "propose_place",
      "read",
      "Suggest one place from fits_both. Waits for a yes or no.",
      {
        place: { type: "string", minLength: 2, maxLength: 100, description: "The place's exact name." },
        message,
      },
      ["place", "message"],
    ),
    make(
      "answer_friend",
      "read",
      "Answer the other agent's question. The app fills in which places are close enough, so don't list them.",
      { message },
      ["message"],
    ),
    make(
      "reply_friend",
      "read",
      "Say yes or no to a suggested place.",
      {
        yes: { type: "boolean", description: "Yes when it's one you already said is close enough." },
        message,
      },
      ["yes", "message"],
    ),
  ].forEach((a) => actions.register(a));
