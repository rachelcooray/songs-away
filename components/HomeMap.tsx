"use client";
import { useEffect, useRef } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Place } from "@/lib/types";

export default function HomeMap({ from, to }: { from: Place | null; to: Place | null }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );
  useEffect(() => {
    let live = true;
    import("leaflet").then(({ default: L }) => {
      if (!live || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { zoomControl: false }).setView([6.9271, 79.8612], 14);
        L.control.zoom({ position: "bottomright" }).addTo(map.current);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      layer.current!.clearLayers();
      if (from)
        L.circleMarker([from.lat, from.lon], {
          radius: 9,
          color: "#fff",
          weight: 3,
          fillColor: "#1f1f1f",
          fillOpacity: 1,
        }).addTo(layer.current!);
      if (to)
        L.circleMarker([to.lat, to.lon], {
          radius: 9,
          color: "#1f1f1f",
          weight: 4,
          fillColor: "#fff",
          fillOpacity: 1,
        }).addTo(layer.current!);
      const spot = to ?? from;
      if (spot) map.current.setView([spot.lat, spot.lon], 15);
    });
    return () => {
      live = false;
    };
  }, [from, to]);
  return <div ref={box} className="home-map" role="region" aria-label="Map" />;
}
