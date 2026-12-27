// A shop you ordered from asks this with the code you gave it. It never learns who or where you are.
export const timeLeft = {
  name: "time_left",
  description:
    "How many minutes until someone arrives, from the code their Songs Away trip gave you. Never says who they are, where they are or what they're playing.",
  effect: "read",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["code"],
    properties: {
      code: {
        type: "string",
        minLength: 12,
        maxLength: 12,
        description: "The trip code from the order link.",
      },
    },
  },
  async execute({ code }) {
    const res = await fetch(new URL("/api/share/live", import.meta.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "left", code }),
    });
    const data = await res.json();
    return res.ok ? { ok: true, ...data } : { ok: false, reason: data.error || "That didn't work." };
  },
};
