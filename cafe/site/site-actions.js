// The barista's tools on the café's own page.
import { getMenu, planOrder } from "./shared-actions.js";
import { currentOrder } from "./order.js";

export const registerActions = (actions) =>
  [
    getMenu,
    planOrder,
    {
      name: "get_order",
      effect: "read",
      description:
        "The visitor's order on this page, if there is one: the drink, and how many minutes away they are.",
      inputSchema: { type: "object", additionalProperties: false, properties: {} },
      execute: () => {
        const order = currentOrder();
        return order
          ? { ok: true, ...order }
          : { ok: false, reason: "There's no order yet. They can tap a drink on the menu." };
      },
    },
  ].forEach((a) => actions.register(a));
