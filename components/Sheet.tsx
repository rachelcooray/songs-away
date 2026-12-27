"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  label: string;
  peek: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  children: ReactNode;
  footer?: ReactNode;
};

/** A bottom sheet you can drag, tap or open with the keyboard. On wide screens it's a panel on the left. */
export default function Sheet({ label, peek, open, onOpen, children, footer }: Props) {
  const [full, setFull] = useState(700);
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef({ y: 0, height: 0, time: 0, moved: false });
  useEffect(() => {
    const size = () => setFull(Math.round(window.innerHeight * 0.88));
    size();
    window.addEventListener("resize", size);
    return () => window.removeEventListener("resize", size);
  }, []);
  const low = Math.min(peek, full),
    rest = open ? full : low;

  return (
    <section
      className="sheet"
      data-dragging={drag !== null || undefined}
      aria-label={label}
      style={{ "--height": `${drag ?? rest}px` } as React.CSSProperties}
    >
      <button
        type="button"
        className="grab"
        aria-expanded={open}
        aria-label={open ? "Show less" : "Show more"}
        onClick={() => {
          if (!from.current.moved) onOpen(!open);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { y: e.clientY, height: rest, time: Date.now(), moved: false };
          setDrag(rest);
        }}
        onPointerMove={(e) => {
          if (drag === null) return;
          const by = from.current.y - e.clientY;
          if (Math.abs(by) > 5) from.current.moved = true;
          setDrag(Math.max(120, Math.min(full, from.current.height + by)));
        }}
        onPointerUp={(e) => {
          const by = from.current.y - e.clientY,
            speed = by / Math.max(1, Date.now() - from.current.time);
          setDrag(null);
          if (from.current.moved)
            onOpen(Math.abs(speed) > 0.4 ? speed > 0 : from.current.height + by > (low + full) / 2);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <i />
      </button>
      <div className="sheet-body">{children}</div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </section>
  );
}
