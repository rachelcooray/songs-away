"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "./Icon";

const TABS: [string, string, IconName][] = [
  ["/", "Map", "map"],
  ["/guide", "Guide", "chat"],
  ["/meet", "Meet", "people"],
  ["/artists", "Library", "library"],
  ["/profile", "Profile", "person"],
];

export default function Tabs() {
  const at = usePathname(),
    here = at === "/songs_away" ? "/guide" : at;
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map(([href, name, icon]) => (
        <Link key={href} href={href} aria-current={here === href ? "page" : undefined}>
          <Icon name={icon} />
          <span>{name}</span>
        </Link>
      ))}
    </nav>
  );
}
