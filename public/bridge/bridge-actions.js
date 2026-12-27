// What other agent websites may ask Songs Away. Never a name, a place someone is, or a route.
import { travelTime } from "../travel-time.js";
import { timeLeft } from "../time-left.js";

export const registerActions = (actions) =>
  [travelTime, timeLeft].forEach((a) =>
    actions.register({ ...a, availability: "bridge", callerOrigins: ["*"] }),
  );
