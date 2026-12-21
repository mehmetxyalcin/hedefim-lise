"use client";

import { useEffect, useRef } from "react";
import type { EventKind } from "@/lib/private-schools";

// Sayaç olayları: kişisel veri yok. Aynı oturumda aynı okul ve olay bir kez
// gönderilir (sunucu ayrıca günde bir kez sayar). sendBeacon sayfa
// kapanırken de iletir; dış bağlantıya tıklama kaybolmaz.

const ENDPOINT = "/api/ozel-okullar/olay";

export function sendAdEvent(school: string, kind: EventKind) {
  if (typeof window === "undefined") return;
  const key = `hedefim:ps:${kind}:${school}`;
  try {
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Gizli sekme vb.: yine de gönder; sunucu günlük tekilleştirir.
  }
  const body = JSON.stringify({ school, kind });
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "text/plain" }))) return;
  } catch {
    // sendBeacon yoksa fetch'e düş.
  }
  void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
}

/** Öğe ekranın en az yarısına girince bir kez olay gönderir. */
export function useImpression<T extends Element>(school: string, kind: EventKind) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          sendAdEvent(school, kind);
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [school, kind]);
  return ref;
}
