// The order kept in this browser. A real café would send it to the counter.
const KEY = "tinleaf-cafe-order";
let order = null;
try {
  order = JSON.parse(localStorage.getItem(KEY));
} catch {
  /* private mode */
}

export const currentOrder = () =>
  order && { drink: order.drink, number: order.number, state: order.state, minutes_away: order.minutes };
export const readOrder = () => order;

export function saveOrder(next) {
  order = next;
  try {
    next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}
