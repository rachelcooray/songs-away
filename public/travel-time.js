// One question any website may ask: how long does it take to get between two named places?
export const travelTime = {
  name: "travel_time",
  description:
    "How long it takes to get between two named places, in minutes, with the distance and about how many songs that is. Changes nothing. Use it when someone asks how long it takes from one place to another, or how far this place is from theirs.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["from", "to"],
    properties: {
      from: {
        type: "string",
        minLength: 2,
        maxLength: 100,
        description: "Starting place, by name, such as Galle Face Green, Colombo.",
      },
      to: {
        type: "string",
        minLength: 2,
        maxLength: 100,
        description: "The place to reach, by name and city.",
      },
      mode: {
        type: "string",
        enum: ["walk", "drive"],
        description: "How they travel. Walk unless they say otherwise.",
      },
    },
  },
  async execute(args) {
    const res = await fetch(new URL("/api/distance", import.meta.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
    const data = await res.json();
    return res.ok ? { ok: true, ...data } : { ok: false, reason: data.error || "That didn't work." };
  },
};
