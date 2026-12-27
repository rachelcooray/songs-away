"use client";
import { useEffect } from "react";
import Icon, { type IconName } from "./Icon";

export type Notice = { title: string; text: string; icon?: IconName; emoji?: string };

/** A message that slides down from the top, stays a few seconds, and goes away when tapped. */
export default function Banner({
  notice,
  onDone,
  onTap,
}: {
  notice: Notice | null;
  onDone: () => void;
  onTap?: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    navigator.vibrate?.(30);
    const timer = setTimeout(onDone, 5500);
    return () => clearTimeout(timer);
  }, [notice]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!notice) return null;
  return (
    <button
      key={notice.title + notice.text}
      type="button"
      className="banner"
      role="alert"
      onClick={() => {
        onTap?.();
        onDone();
      }}
    >
      <span className="banner-mark" data-emoji={!!notice.emoji || undefined}>
        {notice.emoji ?? <Icon name={notice.icon ?? "note"} size={22} />}
      </span>
      <span className="names">
        <b>{notice.title}</b>
        <small>{notice.text}</small>
      </span>
    </button>
  );
}
