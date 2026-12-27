"use client";
import { usePathname } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type DependencyList,
  type ReactNode,
} from "react";
import type { GeoJSONSource, Map as GLMap, Marker, StyleSpecification } from "maplibre-gl";
import Icon from "./Icon";
import { colour } from "@/lib/client";
import { pointAt, splitRoute } from "@/lib/split";
import type { Place, RoutePoint } from "@/lib/types";

type GL = typeof import("maplibre-gl");
export type View = {
  from?: Place | null;
  to?: Place | null;
  points?: RoutePoint[];
  songs?: { seconds: number }[];
  /** Seconds of the route already behind finished songs, and the number of the first song in the list. */
  offset?: number;
  first?: number;
  selected?: number | null;
  onSelect?: (index: number) => void;
  /** Seconds into the trip. Set it to follow along from street level. */
  elapsed?: number | null;
  /** Height of the sheet covering the bottom of the map. */
  bottom?: number;
};

const Stage = createContext<(view: View) => void>(() => {});

/** Tell the shared map what to show. */
export function useStage(view: View, deps: DependencyList) {
  const show = useContext(Stage);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => show(view), deps);
}

const STREETS: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

const wide = () => window.matchMedia("(min-width: 800px)").matches;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const heading = (a: RoutePoint, b: RoutePoint) =>
  (Math.atan2((b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;

export default function MapStage({ children }: { children: ReactNode }) {
  const shown = ["/", "/trip", "/journey", "/guide", "/songs_away"].includes(usePathname());
  const [view, setView] = useState<View>({});
  const [ready, setReady] = useState(0);
  const [free, setFree] = useState(false);
  const [broken, setBroken] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const gl = useRef<GL | null>(null);
  const map = useRef<GLMap | null>(null);
  const pins = useRef<Marker[]>([]);
  const you = useRef<Marker | null>(null);
  const latest = useRef(view);
  latest.current = view;

  useEffect(() => {
    if (!shown || map.current || !box.current) return;
    let live = true;
    (async () => {
      const file = "/maplibre/maplibre-gl.mjs";
      const L: GL = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ file);
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const style: StyleSpecification = await fetch(
        `https://tiles.openfreemap.org/styles/${dark ? "dark" : "liberty"}`,
        { signal: AbortSignal.timeout(8000) },
      )
        .then((r) => (r.ok ? r.json() : STREETS))
        .catch(() => STREETS);
      if (!live || !box.current || map.current) return;
      gl.current = L;
      const m = new L.Map({
        container: box.current,
        style,
        center: [79.8612, 6.9171],
        zoom: 13.5,
        maxPitch: 65,
        attributionControl: false,
      });
      m.addControl(
        new L.AttributionControl({
          compact: true,
          customAttribution: '<a href="https://openrouteservice.org">openrouteservice</a>',
        }),
        "bottom-right",
      );
      m.on("load", () => setReady((n) => n + 1));
      m.on("dragstart", () => setFree(true));
      map.current = m;
    })().catch((e) => {
      console.error("map", e);
      setBroken(true);
    });
    return () => {
      live = false;
    };
  }, [shown]);
  useEffect(() => {
    if (shown) map.current?.resize();
  }, [shown]);

  const {
    from,
    to,
    points,
    songs,
    offset = 0,
    first = 0,
    selected = null,
    elapsed = null,
    bottom = 0,
  } = view;
  const following = elapsed !== null;
  const room = () =>
    wide()
      ? { top: 60, bottom: 60, left: 480, right: 60 }
      : { top: following ? 170 : 90, bottom: bottom + (following ? 30 : 66), left: 40, right: 40 };

  // The route, one colour and one number per song.
  useEffect(() => {
    const m = map.current,
      L = gl.current;
    if (!ready || !m || !L) return;
    const features: GeoJSON.Feature[] = [];
    for (const p of pins.current) p.remove();
    pins.current = [];
    const pin = (
      html: string,
      name: string,
      at: { lat: number; lon: number },
      anchor: "center" | "bottom" = "center",
      click?: () => void,
      label?: string,
    ) => {
      const el = document.createElement(click ? "button" : "div");
      el.className = name;
      el.innerHTML = html;
      if (click) {
        el.setAttribute("aria-label", label!);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          click();
        });
      }
      pins.current.push(new L.Marker({ element: el, anchor }).setLngLat([at.lon, at.lat]).addTo(m));
    };
    if (points && songs) {
      const all = splitRoute(points, [...(offset ? [offset] : []), ...songs.map((s) => s.seconds)]);
      all.forEach((part, k) => {
        const i = offset ? k - 1 : k;
        features.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: part.points.map((p) => [p.lon, p.lat]) },
          properties: {
            i,
            color: i < 0 ? "#8e8e93" : colour(i + first),
            dim: i < 0 || (selected !== null && selected !== i) ? 0.45 : 1,
          },
        });
        if (i >= 0)
          pin(
            String(i + first + 1),
            "song-pin",
            part.middle,
            "center",
            () => latest.current.onSelect?.(i),
            `Song ${i + first + 1}`,
          );
        if (i >= 0) (pins.current.at(-1)!.getElement() as HTMLElement).style.background = colour(i + first);
      });
    }
    const data: GeoJSON.FeatureCollection = { type: "FeatureCollection", features };
    const source = m.getSource("route") as GeoJSONSource | undefined;
    if (source) source.setData(data);
    else {
      m.addSource("route", { type: "geojson", data });
      const layout = { "line-cap": "round", "line-join": "round" } as const;
      m.addLayer({
        id: "route-edge",
        type: "line",
        source: "route",
        layout,
        paint: { "line-color": "#fff", "line-width": 13 },
      });
      m.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout,
        paint: { "line-color": ["get", "color"], "line-width": 8, "line-opacity": ["get", "dim"] },
      });
      m.on("click", "route", (e) => {
        const i = e.features?.[0]?.properties.i;
        if (i >= 0) latest.current.onSelect?.(i);
      });
    }
    const start = from ?? points?.[0],
      end = to ?? points?.[points.length - 1];
    if (start && !following) pin("", "start-dot", start);
    if (end)
      pin(
        '<svg width="34" height="42" viewBox="0 0 34 42" aria-hidden="true"><path d="M17 1.500C8.500 1.500 2 8 2 16c0 10 15 24 15 24s15-14 15-24c0-8-6.500-14.500-15-14.500z" fill="#e11d62" stroke="#fff" stroke-width="2.500"/><circle cx="17" cy="16" r="5.500" fill="#fff"/></svg>',
        "end-pin",
        end,
        "bottom",
      );
  }, [ready, points, songs, offset, first, selected, from, to, following]);

  // Before the trip: fit everything above the sheet.
  useEffect(() => {
    const m = map.current,
      L = gl.current;
    if (!ready || !m || !L || following) return;
    you.current?.remove();
    you.current = null;
    setFree(false);
    if (points?.length) {
      const b = new L.LngLatBounds();
      for (const p of points) b.extend([p.lon, p.lat]);
      m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); // Otherwise the last screen's padding is added to this one.
      m.fitBounds(b, { padding: room(), bearing: 0, pitch: 0, duration: calm() ? 0 : 900, maxZoom: 17 });
    } else {
      const spot = to ?? from;
      if (spot)
        m.easeTo({
          center: [spot.lon, spot.lat],
          zoom: 15,
          bearing: 0,
          pitch: 0,
          padding: room(),
          duration: calm() ? 0 : 700,
        });
    }
  }, [ready, points, from, to, following, bottom]);

  // During the trip: follow from behind, facing the way you're going.
  useEffect(() => {
    const m = map.current,
      L = gl.current;
    if (!ready || !m || !L || elapsed === null || !points) return;
    const here = pointAt(points, elapsed),
      ahead = pointAt(points, elapsed + 8);
    const turn = ahead.lat === here.lat && ahead.lon === here.lon ? m.getBearing() : heading(here, ahead);
    if (!you.current) {
      const el = document.createElement("div");
      el.className = "you-arrow";
      el.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 17-7-4-7 4z" fill="#fff"/></svg>';
      you.current = new L.Marker({ element: el, rotationAlignment: "map", pitchAlignment: "map" })
        .setLngLat([here.lon, here.lat])
        .addTo(m);
    }
    you.current.setLngLat([here.lon, here.lat]).setRotation(turn);
    if (!free)
      m.easeTo({
        center: [here.lon, here.lat],
        bearing: turn,
        pitch: 55,
        zoom: 17,
        padding: { ...room(), top: wide() ? 200 : 260 },
        duration: calm() ? 0 : 600,
        easing: (t) => t,
      });
  }, [ready, elapsed, points, free, bottom]);

  return (
    <Stage.Provider value={setView}>
      <div className="stage" hidden={!shown} style={{ "--sheet": `${bottom}px` } as React.CSSProperties}>
        <div ref={box} className="stage-map" role="region" aria-label="Map" />
        {broken && <p className="stage-broken">The map couldn&apos;t load. Everything else still works.</p>}
        {following && free && (
          <button
            type="button"
            className="round recentre"
            aria-label="Follow me again"
            onClick={() => setFree(false)}
          >
            <Icon name="locate" />
          </button>
        )}
      </div>
      {children}
    </Stage.Provider>
  );
}
