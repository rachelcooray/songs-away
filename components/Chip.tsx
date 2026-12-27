import Icon, { type IconName } from "./Icon";

/** The colours of the logo and the route, plus two more from the same family. */
export const TINT = {
  orange: "#d9730d",
  green: "#2b8a57",
  pink: "#c93b72",
  teal: "#2a7f9e",
  indigo: "#5856d6",
  red: "#d0342c",
  blue: "#0071e3",
};

export type Tint = keyof typeof TINT;

/** A small coloured icon at the start of a list row. */
export default function Chip({ icon, tint }: { icon: IconName; tint: Tint }) {
  return (
    <span className="row-icon" style={{ background: TINT[tint] }}>
      <Icon name={icon} size={18} />
    </span>
  );
}

/** Kinds of place, with the same colour everywhere. */
export const KINDS: [string, string, IconName, Tint][] = [
  ["coffee", "Coffee", "cup", "orange"],
  ["food", "Food", "fork", "red"],
  ["park", "Parks", "tree", "green"],
  ["sight", "Sights", "camera", "teal"],
];
