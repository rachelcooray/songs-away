const PATHS = {
  play: "M8 5v14l11-7z",
  pause: "M6.5 5h4v14h-4zM13.5 5h4v14h-4z",
  next: "M4 6v12l8-6zM12 6v12l8-6z",
  prev: "M20 6v12l-8-6zM12 6v12l-8-6z",
};

const LINES = {
  back: "M15 5l-7 7 7 7",
  share: "M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  cup: "M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3v2.500M12.500 3v2.500",
  fork: "M7 3v7a2.500 2.500 0 0 0 5 0V3M9.500 3v18M17.500 3c-2 1.500-2.500 4-2.500 6.500s1 3.500 2.500 3.500M17.500 3v18",
  tree: "M12 3l5.500 7.500h-3L19 17H5l4.500-6.500h-3zM12 17v4",
  camera: "M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 10a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600",
  key: "M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12.500L20 3.500M16.500 7l3 3",
  folder: "M3.500 6h6l2 2.500h9V19h-17z",
  mute: "M4 9.500v5h4l5 4v-13l-5 4zM17 10l4 4M21 10l-4 4",
  chat: "M4 5.500h16v11H11l-4.500 4v-4H4z",
  "next-row": "M9 5l7 7-7 7",
  people:
    "M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20c0-3.500 2.800-5.500 6.500-5.500s6.500 2 6.500 5.500M16 4.500a3.500 3.500 0 0 1 0 6.300M17.500 14.800c2.500.6 4 2.400 4 5.200",
  radius: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h.01",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21",
  send: "M12 20V4M5 11l7-7 7 7",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  swap: "M20 11a8 8 0 0 0-14.500-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 4L20 15M20 20v-5h-5",
  shuffle: "M3 7h3.500l9 10H21M3 17h3.500l2.800-3.100M12.700 10.100L15.500 7H21M18 4l3 3-3 3M18 14l3 3-3 3",
  unlock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.700-1.400",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  left: "M18 20v-7a4 4 0 0 0-4-4H5M9 4L4 9l5 5",
  right: "M6 20v-7a4 4 0 0 1 4-4h9M15 4l5 5-5 5",
  up: "M12 21V4M6 10l6-6 6 6",
  flag: "M6 21V4h12l-3 4 3 4H6",
  check: "M5 12.500l4.500 4.500L19 7",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.500V12l3 2",
  place:
    "M12 21s7-6 7-11.500a7 7 0 0 0-14 0C5 15 12 21 12 21M12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5",
  locate: "M20 4L4 11l7 2 2 7z",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  library:
    "M9 18V6l11-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3.5-6.5 8-6.5s8 2.500 8 6.500",
  voice: "M4 9.500v5h4l5 4v-13l-5 4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11",
  note: "M9 18V5l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0",
};

export type IconName = keyof typeof PATHS | keyof typeof LINES;

export default function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const solid = name in PATHS;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={solid ? "currentColor" : "none"}
      stroke={solid ? "none" : "currentColor"}
      strokeWidth={name === "more" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={solid ? PATHS[name as keyof typeof PATHS] : LINES[name as keyof typeof LINES]} />
    </svg>
  );
}
