// The guide's tools. Each one calls the same code the app's own buttons use (lib/guide.ts).
import { travelTime } from "./travel-time.js";
import { timeLeft } from "./time-left.js";

const run = (name) => (args) => {
  const all = globalThis.songsAwayActions;
  if (!all?.[name]) return { ok: false, reason: "Open the Guide page to use this." };
  return all[name](args);
};

const text = (description, max = 100) => ({ type: "string", minLength: 1, maxLength: max, description });
const start = text(
  "Only if they name a starting place, or a tool said it doesn't know where they are. A place name.",
);

const mode = { type: "string", enum: ["walk", "drive"], description: "Walk unless they say drive or car." };
const minutes = {
  type: "integer",
  minimum: 5,
  maximum: 120,
  description: "How many minutes. If they gave a number of songs, count 3.5 minutes for each.",
};

const make = (name, effect, description, properties = {}, required = []) => ({
  name,
  effect,
  description,
  inputSchema: { type: "object", additionalProperties: false, properties, required },
  execute: run(name),
});

export const registerActions = (actions) =>
  [
    make(
      "get_trip",
      "read",
      "Read the trip on screen: destination, minutes, songs, current playlist, where the music comes from and the local time. Call it before answering about the current trip.",
    ),
    make(
      "find_place",
      "read",
      "Search for a place by name. Returns up to five matches with ids for plan_trip.",
      { name: text("Place name, with the city if given.") },
      ["name"],
    ),
    make(
      "places_nearby",
      "read",
      "Find real places of one kind within a number of minutes on foot, 20 at most, from the start. Returns up to five with ids for plan_trip, closest to the asked number first.",
      {
        kind: {
          type: "string",
          enum: ["coffee", "food", "park", "sight"],
          description: "coffee, food, park, or sight for museums, galleries and viewpoints.",
        },
        minutes,
        start,
      },
      ["kind", "minutes"],
    ),
    make(
      "plan_trip",
      "write",
      "Show the route and matching playlist to a place on the map. Replaces the trip on screen. Doesn't start it.",
      { placeId: text("An id from find_place or places_nearby in this chat.", 12), mode, start },
      ["placeId"],
    ),
    make(
      "plan_loop",
      "write",
      "Show a walk that ends where it began and takes about this many minutes. Replaces the trip on screen. Doesn't start it.",
      { minutes, start },
      ["minutes"],
    ),
    make(
      "choose_artists",
      "write",
      "Use only these artists for the music. Refuses when their songs aren't available.",
      {
        artists: {
          type: "array",
          minItems: 1,
          maxItems: 5,
          items: { type: "string", minLength: 1, maxLength: 80 },
          description: "Artist names.",
        },
      },
      ["artists"],
    ),
    make("change_songs", "write", "Pick different songs for the trip on screen.", {
      number: {
        type: "integer",
        minimum: 1,
        maximum: 60,
        description: "Change only the song at this position. Leave out to change them all.",
      },
    }),
    make(
      "start_meet",
      "write",
      "Prepare an invite to meet a friend. With around, the two people's own agents agree on a place in the middle. Without it, the app finds the middle. Neither person sees where the other is. The visitor sends the invite themselves.",
      {
        around: text("A place name to meet around, when they gave one."),
        kind: {
          type: "string",
          enum: ["coffee", "food", "park", "sight"],
          description: "What they'd like to do.",
        },
        start,
      },
      ["kind"],
    ),
    make(
      "order_ahead",
      "write",
      "Prepare a drink order at Tinleaf Café for the trip on screen, and show a button that opens it on the café's own page, where the visitor places it. The café gets a code that only answers how many minutes away they are. Doesn't place the order.",
      { drink: text("The drink, as the café named it.", 60) },
      ["drink"],
    ),
    travelTime,
    timeLeft,
  ].forEach((action) => actions.register(action));
