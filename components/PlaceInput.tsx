"use client";
import { useEffect, useId, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { post } from "@/lib/client";
import { searchNear } from "@/lib/place";
import type { Place } from "@/lib/types";

type Props = {
  label: string;
  /** Search-bar look: no visible label. */
  bare?: boolean;
  placeholder: string;
  value: Place | null;
  onChange: (place: Place | null) => void;
  onError: (message: string) => void;
  /** A button inside the right end of the search bar. */
  end?: React.ReactNode;
};

export default function PlaceInput({ label, placeholder, value, onChange, onError, bare, end }: Props) {
  const id = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [active, setActive] = useState(0);
  const report = useRef(onError);
  report.current = onError;

  useEffect(() => {
    if (value || text.trim().length < 2) {
      setFound(null);
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { places } = await post<{ places: Place[] }>("/api/places", { text, near: searchNear() });
        if (!stale) {
          setFound(places);
          setActive(0);
          report.current("");
        }
      } catch (error) {
        if (!stale) report.current((error as Error).message);
      }
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, value]);

  const choose = (place: Place) => {
    onChange(place);
    setFound(null);
  };
  const open = !!found && !value;

  return (
    <div className="stack">
      <label htmlFor={id} className={bare ? "hidden-label" : undefined}>
        {label}
      </label>
      <div className={bare ? "place bare" : "place"}>
        {bare && <Icon name="search" size={19} />}
        <input
          id={id}
          type="text"
          autoComplete="off"
          placeholder={placeholder}
          value={value?.label ?? text}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && found.length ? `${id}-${active}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            if (value) onChange(null);
          }}
          onBlur={() => setFound(null)}
          onKeyDown={(e) => {
            if (!open || !found.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
            }
            if (e.key === "Enter") {
              e.preventDefault();
              choose(found[active]);
            }
            if (e.key === "Escape") setFound(null);
          }}
        />
        {end}
        {open && (
          <ul className="options" id={`${id}-list`} role="listbox" aria-label={label}>
            {found.map((p, i) => (
              <li
                key={`${p.lat},${p.lon}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(p);
                }}
              >
                {p.label}
              </li>
            ))}
            {!found.length && (
              <li role="option" aria-selected={false} aria-disabled onMouseDown={(e) => e.preventDefault()}>
                No places found. Try a nearby landmark.
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
