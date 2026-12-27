"use client";
import { useEffect, useRef } from "react";
import type { CircleMarker, LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { colour } from "@/lib/client";
import { pointAt, splitRoute } from "@/lib/split";
import type { RoutePoint, Song } from "@/lib/types";

type Props = {
  points: RoutePoint[];
  songs: Song[];
  /** The song to light up, or null to show them all equally. */
  selected: number | null;
  onSelect: (index: number) => void;
  /** Seconds into the walk, or null before it starts. */
  elapsed: number | null;
  /** Seconds of the route already covered by finished songs. */
  offset?: number;
  /** Which song number the list starts at. */
  first?: number;
};

export default function RouteMap({
  points,
  songs,
  selected,
  onSelect,
  elapsed,
  offset = 0,
  first = 0,
}: Props) {
  const walker = useRef<CircleMarker | null>(null);
  const followed = useRef(false);
  const select = useRef(onSelect);
  select.current = onSelect;
  const place = useRef(elapsed);
  place.current = elapsed;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
      layer.current = null;
      walker.current = null;
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://openrouteservice.org">openrouteservice</a>, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        map.current.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lon])), { padding: [36, 36] });
        layer.current = L.layerGroup().addTo(map.current);
      }
      const group = layer.current!;
      group.clearLayers();
      const path = points.map((p) => [p.lat, p.lon] as [number, number]);
      L.polyline(path, { color: "#fff", weight: 12, interactive: false }).addTo(group);
      const all = splitRoute(points, [...(offset ? [offset] : []), ...songs.map((s) => s.seconds)]);
      const parts = offset ? all.slice(1) : all;
      if (offset && all[0])
        L.polyline(
          all[0].points.map((p) => [p.lat, p.lon] as [number, number]),
          { color: "#8a8a8a", weight: 7, opacity: 0.5, interactive: false },
        ).addTo(group);
      parts.forEach((part, i) =>
        L.polyline(
          part.points.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: colour(i + first),
            weight: selected === i ? 11 : 7,
            opacity: selected === null || selected === i ? 1 : 0.35,
            lineCap: "butt",
          },
        )
          .on("click", () => select.current(i))
          .addTo(group),
      );
      parts.forEach((part, i) => {
        if (i)
          L.circleMarker([part.points[0].lat, part.points[0].lon], {
            radius: 5,
            color: "#1f1f1f",
            weight: 1.5,
            fillColor: "#fff",
            fillOpacity: 1,
            interactive: false,
          }).addTo(group);
        const pin = L.marker([part.middle.lat, part.middle.lon], {
          keyboard: false,
          zIndexOffset: selected === i ? 1000 : 0,
          icon: L.divIcon({
            className: "",
            iconSize: [26, 26],
            html: `<div class="pin" style="border-color:${colour(i + first)}">${i + first + 1}</div>`,
          }),
        })
          .on("click", () => select.current(i))
          .addTo(group);
        if (selected === i) {
          const name = document.createElement("span");
          name.textContent = songs[i].title;
          pin.bindTooltip(name, {
            permanent: true,
            direction: "right",
            offset: [14, 0],
            className: "song-label",
          });
        }
      });
      L.circleMarker(path[0], { radius: 8, color: "#fff", weight: 3, fillColor: "#1f1f1f", fillOpacity: 1 })
        .bindTooltip("Start")
        .addTo(group);
      L.circleMarker(path[path.length - 1], {
        radius: 8,
        color: "#1f1f1f",
        weight: 4,
        fillColor: "#fff",
        fillOpacity: 1,
      })
        .bindTooltip("You're there")
        .addTo(group);
      // Zoom in to street level when the journey starts.
      if (place.current !== null && !followed.current) {
        const start = pointAt(points, place.current);
        map.current.setView([start.lat, start.lon], 16);
      }
      followed.current = place.current !== null;
      walker.current = null;
      const at = place.current === null ? null : pointAt(points, place.current);
      if (at)
        walker.current = L.circleMarker([at.lat, at.lon], {
          radius: 9,
          color: "#fff",
          weight: 3,
          fillColor: "#1f1f1f",
          fillOpacity: 1,
          className: "walker",
          interactive: false,
        }).addTo(group);
      const lit = selected === null || place.current !== null ? null : parts[selected];
      if (lit) map.current.panInside([lit.middle.lat, lit.middle.lon], { padding: [70, 50] });
    })();
    return () => {
      cancelled = true;
    };
  }, [points, songs, selected, elapsed === null, offset, first]);

  useEffect(() => {
    if (elapsed === null || !walker.current) return;
    const at = pointAt(points, elapsed);
    walker.current.setLatLng([at.lat, at.lon]);
    map.current?.panInside([at.lat, at.lon], { padding: [60, 60] });
  }, [points, elapsed]);

  return (
    <div
      ref={box}
      className="map"
      role="region"
      aria-label="Map of your route, with one colour for each song"
    />
  );
}
