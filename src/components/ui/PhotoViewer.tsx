"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";

// Tam ekran fotoğraf görüntüleyicisi (okul fotoğrafı ve özel okul galerisi).
// Fotoğraflar arasında düğme, ok tuşu ve parmakla kaydırarak geçilir; dokunma/
// tık, tekerlek ve iki parmakla yakınlaşır. Görünümü globals.css
// (.photo-viewer) verir; .landing ya da .ilan içinde kullanılmalı.

export type ViewerPhoto = { src: string; alt: string };
export type PhotoViewerHandle = { open: (index?: number) => void };

type Props = {
  photos: ViewerPhoto[];
  /** Üst satırda ve pencerenin adında görünür. */
  name: string;
  ref: Ref<PhotoViewerHandle>;
};

const MIN = 1;
const MAX = 4;
const TAP_ZOOM = 2.5;
/** Küçük kaynak görüntü sahneye sığdırılırken en fazla bu kadar büyütülür. */
const MAX_UPSCALE = 2;
/** Fotoğraf değiştiren parmak kaydırmasının en kısa yolu (px). */
const SWIPE_MIN = 48;

type View = { s: number; x: number; y: number };
const RESET: View = { s: 1, x: 0, y: 0 };

export function PhotoViewer({ photos, name, ref }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>(RESET);
  const [gesture, setGesture] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  // Dokunuşun başladığı öğe: pointer yakalandıktan sonra pointerup hedefi
  // hep sahne olur, o yüzden basılan yer burada saklanır.
  const start = useRef<{
    view: View;
    dist: number;
    mid: { x: number; y: number };
    moved: boolean;
    onImage: boolean;
    /** İki parmak hareketinin devamı fotoğraf değiştirmez. */
    canSwipe: boolean;
  } | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null);
  const many = photos.length > 1;
  // Liste kısalırsa (panelde fotoğraf silinince) son fotoğrafa düş.
  const current = Math.min(index, photos.length - 1);
  const photo = photos[current];

  // Görüntü sahneye sığacak boyutta çizilir; küçük fotoğraflar da ekranı
  // doldursun diye (en fazla iki katına kadar) büyütülür.
  const fit =
    natural && stageSize && stageSize.w > 0
      ? (() => {
          const gutter = stageSize.w < 640 ? 16 : 56;
          const scale = Math.min(
            (stageSize.w - gutter * 2) / natural.w,
            stageSize.h / natural.h,
            MAX_UPSCALE,
          );
          return { w: Math.round(natural.w * scale), h: Math.round(natural.h * scale) };
        })()
      : null;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setStageSize({ w: width, h: height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // Görüntü sahneden taşmadıkça kaydırılamaz; taşan kısım kadar kayar.
  const clamp = useCallback((next: View): View => {
    const stage = stageRef.current;
    const img = imgRef.current;
    const s = Math.min(MAX, Math.max(MIN, next.s));
    if (!stage || !img || s === 1) return { s, x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * s - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - stage.clientHeight) / 2);
    return {
      s,
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }, []);

  // İmlecin altındaki nokta ölçek değişince yerinde kalır.
  const zoomAt = useCallback(
    (from: View, s: number, clientX?: number, clientY?: number): View => {
      const stage = stageRef.current;
      if (!stage) return clamp({ ...from, s });
      const rect = stage.getBoundingClientRect();
      const px = clientX == null ? 0 : clientX - (rect.left + rect.width / 2);
      const py = clientY == null ? 0 : clientY - (rect.top + rect.height / 2);
      const ns = Math.min(MAX, Math.max(MIN, s));
      const ux = (px - from.x) / from.s;
      const uy = (py - from.y) / from.s;
      return clamp({ s: ns, x: px - ux * ns, y: py - uy * ns });
    },
    [clamp],
  );

  // Komşu fotoğraflar önceden iner; geçiş beklemeden olur.
  const preloadAround = (center: number) => {
    for (const step of [1, -1]) {
      const neighbour = photos[(center + step + photos.length) % photos.length];
      if (neighbour) new window.Image().src = neighbour.src;
    }
  };

  const show = (next: number) => {
    setView(RESET);
    if (next !== current) setNatural(null);
    setIndex(next);
    if (many) preloadAround(next);
  };

  useImperativeHandle(ref, () => ({
    open: (next = 0) => {
      show(next);
      // Görüntü hidrasyondan önce yüklendiyse onLoad kaçmış olabilir.
      const img = imgRef.current;
      if (next === current && img?.complete && img.naturalWidth) {
        setNatural({ w: img.naturalWidth, h: img.naturalHeight });
      }
      dialogRef.current?.showModal();
      document.documentElement.style.overflow = "hidden";
    },
  }));

  // Açıkken sayfadan çıkılırsa kaydırma kilidi kalmasın.
  useEffect(() => () => {
    document.documentElement.style.overflow = "";
  }, []);

  const close = () => dialogRef.current?.close();

  const go = (step: number) => show((current + step + photos.length) % photos.length);

  // React'in wheel dinleyicisi pasif; sayfa kaydırmasını durdurmak için elle bağlanır.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0025));
      setView((v) => zoomAt(v, v.s * factor, event.clientX, event.clientY));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Sahnedeki önceki/sonraki düğmeleri kendi tıklamalarını alır.
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pts = [...pointers.current.values()];
    const mid =
      pts.length >= 2
        ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
        : { x: event.clientX, y: event.clientY };
    const dist = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    start.current = {
      view,
      dist,
      mid,
      moved: pts.length >= 2,
      onImage: event.target === imgRef.current,
      canSwipe: pts.length === 1,
    };
    setGesture(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !start.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pts = [...pointers.current.values()];
    const s0 = start.current;
    if (pts.length >= 2 && s0.dist > 0) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const scaled = zoomAt(s0.view, s0.view.s * (dist / s0.dist), s0.mid.x, s0.mid.y);
      setView(clamp({ ...scaled, x: scaled.x + mid.x - s0.mid.x, y: scaled.y + mid.y - s0.mid.y }));
      return;
    }
    const dx = event.clientX - s0.mid.x;
    const dy = event.clientY - s0.mid.y;
    if (!s0.moved && Math.hypot(dx, dy) > 4) s0.moved = true;
    if (s0.moved && s0.view.s > 1) {
      setView(clamp({ ...s0.view, x: s0.view.x + dx, y: s0.view.y + dy }));
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    const s0 = start.current;
    if (pointers.current.size === 0) {
      setGesture(false);
      start.current = null;
      const dx = s0 ? event.clientX - s0.mid.x : 0;
      const dy = s0 ? event.clientY - s0.mid.y : 0;
      if (s0?.moved) {
        // Sığdırılmış fotoğrafta yatay kaydırma sıradakine geçer.
        const swiped = s0.canSwipe && s0.view.s === 1 && Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.5;
        if (many && swiped && event.type === "pointerup") go(dx < 0 ? 1 : -1);
        return;
      }
      // Sürüklemeden bırakılan tek dokunuş: yakınlaştır ya da sığdır.
      if (s0?.onImage) {
        setView((v) => (v.s > 1 ? RESET : zoomAt(v, TAP_ZOOM, event.clientX, event.clientY)));
      } else if (s0) {
        // Görüntünün dışına dokunmak görüntüleyiciyi kapatır.
        close();
      }
    } else {
      // İki parmaktan biri kalktı: kalan parmakla kaydırma yeni noktadan sürer.
      const [rest] = [...pointers.current.values()];
      start.current = { view, dist: 0, mid: rest, moved: true, onImage: false, canSwipe: false };
    }
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    const step = 60;
    switch (event.key) {
      case "+":
      case "=":
        setView((v) => zoomAt(v, v.s * 1.5));
        break;
      case "-":
      case "_":
        setView((v) => zoomAt(v, v.s / 1.5));
        break;
      case "0":
        setView(RESET);
        break;
      case "ArrowLeft":
      case "ArrowRight":
        if (view.s === 1 && many) go(event.key === "ArrowLeft" ? -1 : 1);
        else setView((v) => clamp({ ...v, x: v.x + (event.key === "ArrowLeft" ? step : -step) }));
        break;
      case "ArrowUp":
      case "ArrowDown":
        setView((v) => clamp({ ...v, y: v.y + (event.key === "ArrowUp" ? step : -step) }));
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const percent = Math.round(view.s * 100);
  const toolButton = cn(
    "flex h-11 w-11 items-center justify-center rounded-xl text-white transition-colors hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent",
    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30",
  );

  return (
    <dialog
      ref={dialogRef}
      aria-label={many ? `${name} fotoğrafları` : `${name} fotoğrafı`}
      onClose={() => {
        document.documentElement.style.overflow = "";
        setView(RESET);
      }}
      onKeyDown={onKeyDown}
      className="photo-viewer m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 text-white"
    >
      <div className="photo-viewer-frame flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-5">
          <p className="min-w-0 pt-2.5 font-display text-[15px] leading-snug font-bold text-balance sm:text-base">
            {name}
            {many && (
              <span aria-live="polite" className="ml-3 font-mono text-[13px] font-medium tracking-[0.06em] text-white/60 tabular">
                {current + 1} / {photos.length}
              </span>
            )}
          </p>
          <button type="button" onClick={close} aria-label="Kapat" className={toolButton}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={cn(
            "relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden select-none",
            view.s > 1 ? (gesture ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            key={`${current}-${photo.src}`}
            src={photo.src}
            alt={photo.alt}
            draggable={false}
            decoding="async"
            onLoad={(event) =>
              setNatural({
                w: event.currentTarget.naturalWidth,
                h: event.currentTarget.naturalHeight,
              })
            }
            className={cn(
              "rounded-lg object-contain will-change-transform",
              fit ? "max-w-none" : "max-h-full max-w-[calc(100%-2rem)]",
              !gesture && "transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
            )}
            style={{
              width: fit?.w,
              height: fit?.h,
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`,
            }}
          />
          {many && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                aria-label="Önceki fotoğraf"
                className={cn(toolButton, "absolute top-1/2 left-2 -translate-y-1/2 bg-black/55")}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                aria-label="Sonraki fotoğraf"
                className={cn(toolButton, "absolute top-1/2 right-2 -translate-y-1/2 bg-black/55")}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5">
          <div
            role="group"
            aria-label="Yakınlaştırma"
            className="flex items-center gap-1 rounded-2xl border border-white/15 bg-black/35 p-1"
          >
            <button
              type="button"
              onClick={() => setView((v) => zoomAt(v, v.s / 1.5))}
              disabled={view.s <= MIN}
              aria-label="Uzaklaştır"
              className={toolButton}
            >
              <Minus className="h-5 w-5" />
            </button>
            <span
              aria-live="polite"
              className="w-14 text-center font-mono text-[13px] font-medium tracking-[0.08em] tabular"
            >
              %{percent}
            </span>
            <button
              type="button"
              onClick={() => setView((v) => zoomAt(v, v.s * 1.5))}
              disabled={view.s >= MAX}
              aria-label="Yakınlaştır"
              className={toolButton}
            >
              <Plus className="h-5 w-5" />
            </button>
            <span aria-hidden className="mx-1 h-6 w-px bg-white/15" />
            <button
              type="button"
              onClick={() => setView(RESET)}
              disabled={view.s === 1}
              aria-label="Sığdır"
              className={toolButton}
            >
              <RotateCcw className="h-[18px] w-[18px]" />
            </button>
          </div>
          <p className="text-center font-display text-[13px] font-medium tracking-[0.06em] text-white/55 uppercase">
            <span className="sm:hidden">{many ? "Kaydırarak geçin · dokunarak büyütün" : "Dokunun ya da iki parmakla büyütün"}</span>
            <span className="hidden sm:inline">Tıklayın ya da tekerlekle büyütün · sürükleyerek gezinin</span>
          </p>
        </div>
      </div>
    </dialog>
  );
}
