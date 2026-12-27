// Questions any website's agent may ask the café. They change nothing and use only the public menu.
import { ADDRESS, CAFE, findDrink, MENU, plan, rupees } from "./menu.js";

export const getMenu = {
  name: "get_menu",
  effect: "read",
  description:
    "The café's drinks with prices and how long each takes to make, and the address. Call it before answering about drinks or prices.",
  inputSchema: { type: "object", additionalProperties: false, properties: {} },
  execute: () => ({
    ok: true,
    cafe: CAFE,
    address: ADDRESS,
    note: "A demo café. No real orders or payments.",
    drinks: MENU.map((d) => ({ name: d.name, price: rupees(d.price), minutes_to_make: d.minutes })),
  }),
};

export const planOrder = {
  name: "plan_order",
  effect: "read",
  description:
    "Check whether a drink can be ready when someone arrives, and when the café would start making it. Doesn't order anything.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["drink", "minutes_away"],
    properties: {
      drink: {
        type: "string",
        minLength: 2,
        maxLength: 60,
        description: "A drink from the menu, such as flat white.",
      },
      minutes_away: {
        type: "integer",
        minimum: 0,
        maximum: 240,
        description: "How many minutes until they arrive.",
      },
    },
  },
  execute: ({ drink, minutes_away }) => {
    const found = findDrink(drink);
    if (!found)
      return {
        ok: false,
        reason: `We don't make that. We have ${MENU.map((d) => d.name.toLowerCase()).join(", ")}.`,
      };
    return {
      ok: true,
      drink: found.name,
      drink_id: found.id,
      price: rupees(found.price),
      minutes_to_make: found.minutes,
      ...plan(found, minutes_away),
    };
  },
};
