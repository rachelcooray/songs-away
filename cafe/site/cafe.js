import { ADDRESS, findDrink, MENU, rupees } from "./menu.js";
import { readOrder, saveOrder } from "./order.js";
import { askSongsAway } from "./songs-away.js";

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

const EVERY = 8000;

// Opened from Songs Away: the link carries the drink and a code that only answers "how many minutes away?".
const link = new URLSearchParams(location.search);
const code = /^[\w-]{12}$/.test(link.get("trip") ?? "") ? link.get("trip") : "",
  asked = findDrink(link.get("drink") ?? "");
if (location.search) history.replaceState(null, "", location.pathname);

$("menu").append(
  ...MENU.map((d) =>
    make(
      "li",
      {},
      make("span", { className: "drink", textContent: d.name }),
      make("span", { className: "price", textContent: rupees(d.price) }),
      Object.assign(make("button", { type: "button", textContent: "Order", onclick: () => offer(d) }), {
        ariaLabel: `Order ${d.name}`,
      }),
    ),
  ),
);

function offer(drink) {
  $("order-title").textContent = drink.name;
  $("order-price").textContent = rupees(drink.price);
  $("order-how").textContent = code
    ? `We'll start it ${drink.minutes} minutes before you get here. Songs Away tells us how many minutes away you are. We never see your location.`
    : `Takes ${drink.minutes} minutes. To have it ready as you walk in, order from Songs Away.`;
  $("order-yes").onclick = () => {
    const last = readOrder()?.number ?? 40;
    saveOrder({
      number: last + 1,
      drink: drink.name,
      minutesToMake: drink.minutes,
      code,
      state: code ? "checking" : "making",
      minutes: null,
    });
    $("order").close();
    show();
    follow();
  };
  $("order").showModal();
}
$("order-no").onclick = () => $("order").close();

/** What the counter does next, from how far away the person is. */
function step(order) {
  if (order.state === "ended") return ["Trip ended", "They ended the trip, so we haven't kept following it."];
  if (order.state === "gone")
    return ["Can't follow this trip", "The code has expired. Tell us when you're close."];
  if (order.state === "arrived") return ["Ready", "It's on the counter."];
  if (order.state === "making" && !order.code)
    return ["Making it now", `About ${order.minutesToMake} minutes.`];
  if (order.state === "not_left") return ["Not started", `We're waiting for you to set off.`];
  if (order.state === "moving")
    return order.minutes <= order.minutesToMake
      ? ["Making it now", "It'll be ready as you walk in."]
      : ["Not started", `Start making it in ${order.minutes - order.minutesToMake} min.`];
  return ["Checking", "Asking Songs Away how far you are."];
}

function show() {
  const order = readOrder();
  $("ticket").hidden = !order;
  if (!order) return;
  const [state, text] = step(order),
    counting = order.minutes > 0 && ["moving", "not_left"].includes(order.state);
  $("ticket").dataset.state = state === "Making it now" ? "making" : state === "Ready" ? "ready" : "waiting";
  $("t-number").textContent = `Order ${order.number}`;
  $("t-drink").textContent = order.drink;
  $("t-songs").hidden = !counting;
  $("t-count").textContent = counting ? order.minutes : "";
  $("t-unit").textContent = counting ? "min away" : "";
  if ($("t-state").textContent !== state) $("t-state").textContent = state;
  $("t-text").textContent = text;
  fill(order, state);
}

/** The glass fills while the drink is being made, and is full when it's ready. */
const POURS = 12,
  pour = (n) => `photos/pour-${String(n).padStart(2, "0")}.webp`;
for (let n = 1; n <= POURS; n++) new Image().src = pour(n);
let level = 0,
  pouring = null;

function fill(order, state) {
  const left = order.minutes ?? order.minutesToMake,
    to =
      state === "Ready"
        ? POURS
        : state === "Making it now"
          ? Math.round(Math.min(0.92, Math.max(0.12, 1 - (left - 0.4) / order.minutesToMake)) * POURS)
          : 0;
  clearInterval(pouring);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches,
    draw = () => {
      $("t-glass").src = pour(level);
      $("t-glass").alt =
        level === 0
          ? "An empty glass on the counter"
          : level === POURS
            ? "A full glass of coffee, ready on the counter"
            : "A glass filling with coffee";
    };
  if (still || to < level) {
    level = to;
    return draw();
  }
  if (to > level)
    pouring = setInterval(() => {
      level++;
      draw();
      if (level >= to) clearInterval(pouring);
    }, 130);
}

let timer = null;

async function follow() {
  clearTimeout(timer);
  const order = readOrder();
  if (!order?.code || ["arrived", "ended", "gone"].includes(order.state)) return;
  try {
    const left = await askSongsAway("time_left", { code: order.code });
    if (readOrder()?.number !== order.number) return;
    saveOrder(left.ok ? { ...order, state: left.state, minutes: left.minutes } : { ...order, state: "gone" });
  } catch (error) {
    console.warn(error.message);
  }
  show();
  timer = setTimeout(follow, EVERY);
}
$("t-done").onclick = () => {
  clearTimeout(timer);
  saveOrder(null);
  show();
};

// "How long will it take you?", without an AI.
const from = $("from");
$("count").addEventListener("submit", (event) => {
  event.preventDefault();
  $("card-text").textContent = `How long is the walk from ${from.value.trim()} to ${ADDRESS}?`;
  $("card").showModal();
});
$("card-no").onclick = () => $("card").close();
$("card-yes").onclick = async () => {
  $("card").close();
  $("answer").textContent = "Asking Songs Away…";
  $("count-go").disabled = true;
  try {
    const got = await askSongsAway("travel_time", { from: from.value.trim(), to: ADDRESS });
    $("answer").textContent = got.ok ? `It's about a ${got.minutes}-minute walk.` : got.reason;
  } catch (error) {
    $("answer").textContent = error.message;
  }
  $("count-go").disabled = false;
};

show();
follow();
if (asked) offer(asked);
