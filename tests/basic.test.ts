import assert from "node:assert/strict";
import { test } from "node:test";
import { understand } from "../lib/basic.ts";

const cases: [string, object | null][] = [
  [
    "Take me to Independence Square",
    { tool: "plan", to: "Independence Square", start: undefined, mode: "walk" },
  ],
  [
    "drive to Mount Lavinia from Galle Face Green please",
    { tool: "plan", to: "Mount Lavinia", start: "Galle Face Green", mode: "drive" },
  ],
  ["Find me a coffee shop three songs away", { tool: "near", kind: "coffee", minutes: 11, start: undefined }],
  [
    "a park 5 songs away from Galle Face Green",
    { tool: "near", kind: "park", minutes: 18, start: "Galle Face Green" },
  ],
  ["I want a 10-song walk that ends back here", { tool: "loop", minutes: 35, start: undefined }],
  [
    "How many songs is it from Galle Face Green to the Lotus Tower?",
    { tool: "distance", from: "Galle Face Green", to: "the Lotus Tower", mode: "walk" },
  ],
  [
    "how many songs away is the Lotus Tower?",
    { tool: "plan", to: "the Lotus Tower", start: undefined, mode: "walk" },
  ],
  ["Find me a coffee shop 10 minutes away", { tool: "near", kind: "coffee", minutes: 10, start: undefined }],
  ["I want a 30-minute walk that ends back here", { tool: "loop", minutes: 30, start: undefined }],
  [
    "How long is the walk from Galle Face Green to the Lotus Tower?",
    { tool: "distance", from: "Galle Face Green", to: "the Lotus Tower", mode: "walk" },
  ],
  ["Change the second song", { tool: "songs", number: 2 }],
  ["give me different songs", { tool: "songs" }],
  ["I want to meet a friend for coffee", { tool: "meet", kind: "coffee", start: undefined }],
  [
    "I'm meeting Maya for coffee near Independence Square",
    { tool: "meet", kind: "coffee", start: undefined, around: "Independence Square" },
  ],
  [
    "meet a friend for lunch around the Lotus Tower, from Galle Face Green",
    { tool: "meet", kind: "food", start: "Galle Face Green", around: "the Lotus Tower" },
  ],
  [
    "Have a flat white ready for me at Tinleaf Café",
    { tool: "order", drink: "flat white", start: undefined, mode: "walk" },
  ],
  [
    "Have a long black ready at Tinleaf Café, from Galle Face Green",
    { tool: "order", drink: "long black", start: "Galle Face Green", mode: "walk" },
  ],
  ["Book me a taxi to the airport", null],
  ["what's the weather", null],
  ["hello", null],
];
for (const [text, want] of cases)
  test(`understands: ${text}`, () => assert.deepEqual(understand(text), want));
