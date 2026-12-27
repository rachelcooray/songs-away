"use client";
import { useRef, useState } from "react";
import Icon from "./Icon";
import { colour } from "@/lib/client";
import type { Song } from "@/lib/types";

const OPEN = 84;
type Props = {
  song: Song;
  index: number;
  picked?: boolean;
  locked?: boolean;
  editing: boolean;
  onPick?: () => void;
  onEdit: () => void;
  onSwap: () => void;
  onDelete: () => void;
  onLock?: () => void;
};

/** One song. Swipe left to delete, hold to edit, tap the arrows for another suggestion. */
export default function SongRow({
  song,
  index,
  picked,
  locked,
  editing,
  onPick,
  onEdit,
  onSwap,
  onDelete,
  onLock,
}: Props) {
  const [x, setX] = useState(0);
  const [moving, setMoving] = useState(false);
  const g = useRef({
    x: 0,
    y: 0,
    from: 0,
    wide: 1,
    down: false,
    axis: "",
    used: false,
    hold: 0 as unknown as ReturnType<typeof setTimeout>,
  });
  const stop = () => {
    clearTimeout(g.current.hold);
    g.current.down = false;
    setMoving(false);
  };
  return (
    <li data-picked={picked || undefined} data-song={song.id}>
      <button
        type="button"
        className="delete"
        tabIndex={x ? 0 : -1}
        aria-hidden={!x}
        style={{ width: Math.max(OPEN, -x) }}
        onClick={onDelete}
      >
        Delete
      </button>
      <div
        className="song-front"
        data-moving={moving || undefined}
        style={{ transform: x ? `translateX(${x}px)` : undefined }}
        onPointerDown={(e) => {
          const s = g.current;
          Object.assign(s, {
            x: e.clientX,
            y: e.clientY,
            from: x,
            wide: e.currentTarget.offsetWidth,
            down: e.button === 0,
            axis: "",
            used: false,
          });
          clearTimeout(s.hold);
          s.hold = setTimeout(() => {
            s.used = true;
            s.down = false;
            navigator.vibrate?.(10);
            setX(0);
            onEdit();
          }, 500);
        }}
        onPointerMove={(e) => {
          const s = g.current,
            dx = e.clientX - s.x,
            dy = e.clientY - s.y;
          if (!s.down) return;
          if (!s.axis && Math.hypot(dx, dy) > 8) {
            clearTimeout(s.hold);
            s.axis = Math.abs(dx) > Math.abs(dy) && !editing ? "x" : "y";
            if (s.axis === "x") {
              s.used = true;
              setMoving(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }
          if (s.axis === "x") setX(Math.min(0, s.from + dx));
        }}
        onPointerUp={() => {
          const s = g.current;
          if (s.axis === "x") {
            if (-x > s.wide * 0.55) onDelete();
            else setX(-x > OPEN / 2 ? -OPEN : 0);
          }
          stop();
        }}
        onPointerCancel={() => {
          setX(0);
          stop();
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {editing && (
          <button type="button" className="minus" aria-label={`Delete ${song.title}`} onClick={onDelete}>
            <i />
          </button>
        )}
        <button
          type="button"
          className="song-row"
          aria-pressed={picked}
          onKeyDown={(e) => {
            if (e.key === "Delete" || e.key === "Backspace") onDelete();
          }}
          onClick={() => {
            if (g.current.used) return;
            if (x) setX(0);
            else if (!editing) onPick?.();
          }}
        >
          <span className="number" style={{ background: colour(index) }}>
            {index + 1}
          </span>
          <span className="names">
            <b>
              {song.title}
              {locked && !editing && (
                <span className="locked">
                  <Icon name="lock" size={14} />
                </span>
              )}
            </b>
            <small>{song.artist}</small>
          </span>
        </button>
        {editing && onLock ? (
          <button
            type="button"
            className="row-action"
            aria-pressed={!!locked}
            aria-label={`Keep ${song.title}`}
            onClick={onLock}
          >
            <Icon name={locked ? "lock" : "unlock"} size={21} />
          </button>
        ) : (
          !editing && (
            <button
              type="button"
              className="row-action"
              aria-label={`Suggest another song instead of ${song.title}`}
              onClick={() => {
                if (!g.current.used) onSwap();
              }}
            >
              <Icon name="swap" size={21} />
            </button>
          )
        )}
      </div>
    </li>
  );
}
