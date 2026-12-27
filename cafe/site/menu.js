// The café's menu and its one rule: start each drink so it's ready as you walk in.
export const CAFE = "Tinleaf Café";
export const ADDRESS = "Independence Square, Colombo";
export const MENU = [
  { id: "flat-white", name: "Flat white", price: 950, minutes: 4 },
  { id: "long-black", name: "Long black", price: 750, minutes: 3 },
  { id: "iced-coffee", name: "Iced milk coffee", price: 890, minutes: 5 },
  { id: "ginger-tea", name: "Ginger plain tea", price: 450, minutes: 6 },
  { id: "lime-juice", name: "Fresh lime juice", price: 600, minutes: 3 },
];

export const rupees = (n) => `Rs ${n.toLocaleString("en-US")}`;
export const findDrink = (text) => {
  const want = String(text)
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();
  return (
    MENU.find((d) => d.id.replace("-", " ") === want || d.name.toLowerCase() === want) ??
    MENU.find((d) => want && (d.name.toLowerCase().includes(want) || want.includes(d.name.toLowerCase())))
  );
};

/** When to start a drink for someone who is this many minutes away. */
export function plan(drink, minutes) {
  const wait = Math.max(0, minutes - drink.minutes);
  return {
    start_in_minutes: wait,
    ready_on_arrival: minutes >= drink.minutes,
    extra_wait_minutes: Math.max(0, drink.minutes - minutes),
  };
}
