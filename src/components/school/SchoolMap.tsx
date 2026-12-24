"use client";

import { useEffect, useRef, useState } from "react";
import type { SchoolCoordinates } from "@/lib/school-detail";
import { MICRO } from "./doc-styles";

// Okulun konum haritası. Leaflet yalnız harita ekrana yaklaşınca yüklenir;
// okul sayfasının ilk açılışı ağırlaşmaz. Zemin OpenStreetMap; globals.css
// renklerini soluklaştırır ki renk yükü mavi işarette kalsın. (CARTO
// Positron denendi: artık API anahtarı istiyor.)
// Fare tekerleği sayfayı kaydırır, haritayı büyütmez; dokunmatikte tek parmak
// sayfayı kaydırır, iki parmak haritayı büyütür.

type Props = { coordinates: SchoolCoordinates; name: string };

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları';

export function SchoolMap({ coordinates, name }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waiting" | "ready" | "error">("waiting");
  const { latitude, longitude } = coordinates;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;

    async function draw(target: HTMLDivElement) {
      try {
        const L = await import("leaflet");
        if (cancelled) return;
        const coarse = window.matchMedia("(pointer: coarse)").matches;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        map = L.map(target, {
          center: [latitude, longitude],
          zoom: 15,
          minZoom: 9,
          maxZoom: 19,
          scrollWheelZoom: false,
          dragging: !coarse,
          touchZoom: true,
          zoomAnimation: !calm,
          fadeAnimation: !calm,
          markerZoomAnimation: !calm,
        });
        map.attributionControl.setPrefix(false);
        L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 })
          .once("load", () => !cancelled && setState("ready"))
          .on("tileerror", () => !cancelled && setState((s) => (s === "waiting" ? "error" : s)))
          .addTo(map);
        L.marker([latitude, longitude], {
          title: name,
          alt: name,
          keyboard: false,
          icon: L.divIcon({
            className: "school-pin",
            html: '<span class="school-pin-halo"></span><span class="school-pin-dot"></span>',
            iconSize: [44, 44],
            iconAnchor: [22, 22],
          }),
        }).addTo(map);
      } catch {
        if (!cancelled) setState("error");
      }
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void draw(el);
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);

    return () => {
      cancelled = true;
      io.disconnect();
      map?.remove();
    };
  }, [latitude, longitude, name]);

  return (
    <div className="school-map relative aspect-[4/3] overflow-hidden rounded-xl sm:aspect-[16/9]">
      <div ref={ref} role="region" aria-label={`${name} konumu, harita`} className="absolute inset-0" />
      {state !== "ready" && (
        <p
          aria-live="polite"
          className={`pointer-events-none absolute inset-0 grid place-items-center ${MICRO}`}
        >
          {state === "error" ? "Harita şu anda yüklenemedi" : "Harita yükleniyor"}
        </p>
      )}
    </div>
  );
}
