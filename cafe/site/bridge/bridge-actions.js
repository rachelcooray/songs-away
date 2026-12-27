// What other websites' agents may ask the café.
import { getMenu, planOrder } from "../shared-actions.js";

export const registerActions = (actions) =>
  [getMenu, planOrder].forEach((a) =>
    actions.register({ ...a, availability: "bridge", callerOrigins: ["*"] }),
  );
