"use client";
import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { colour } from "@/lib/client";
import type { Place } from "@/lib/types";

type Leaflet = typeof import("leaflet");
type Spot = { lat: number; lon: number };
type Props = {
  from: Place;
  rings: Spot[][][];
  count: number;
  places: { place: Place; songs: number }[];
  onPick: (place: Place) => void;
};

export default function RadiusMap({ from, rings, count, places, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [L, setL] = useState<Leaflet | null>(null);

  useEffect(() => {
    let live = true;
    import("leaflet").then((m) => {
      if (live) setL(m.default as unknown as Leaflet);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!L || !box.current) return;
    const m = L.map(box.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([6.9271, 79.8612], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://openrouteservice.org">openrouteservice</a>, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, [L]);
  useEffect(() => {
    const all = rings.flat(2);
    if (L && map.current && all.length)
      map.current.fitBounds(L.latLngBounds(all.map((p) => [p.lat, p.lon])), { padding: [16, 16] });
  }, [L, rings]);
  useEffect(() => {
    if (!L || !layer.current) return;
    const g = layer.current.clearLayers();
    for (let i = Math.min(count, rings.length) - 1; i >= 0; i--)
      for (const ring of rings[i])
        L.polygon(
          ring.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: colour(i),
            weight: i === count - 1 ? 4 : 2,
            fillColor: colour(i),
            fillOpacity: 0.12,
            interactive: false,
          },
        ).addTo(g);
    L.circleMarker([from.lat, from.lon], {
      radius: 9,
      color: "#fff",
      weight: 3,
      fillColor: "#1f1f1f",
      fillOpacity: 1,
      interactive: false,
    }).addTo(g);
    for (const { place, songs } of places) {
      const name = document.createElement("span");
      name.textContent = place.label;
      L.marker([place.lat, place.lon], {
        keyboard: false,
        icon: L.divIcon({
          className: "",
          iconSize: [26, 26],
          html: `<div class="pin" style="border-color:${colour(songs - 1)}">${songs}</div>`,
        }),
      })
        .bindTooltip(name)
        .on("click", () => pick.current(place))
        .addTo(g);
    }
  }, [L, rings, count, places, from]);

  return (
    <div ref={box} className="map" role="region" aria-label={`Map of everywhere within ${count} songs`} />
  );
}
