"use client";

import { useRef } from "react";
import { PhotoViewer, type PhotoViewerHandle } from "@/components/ui/PhotoViewer";
import type { PrivateSchoolPhoto } from "@/types/privateSchool";
import { ILAN_FOCUS } from "./styles";

// Kapak ve fotoğraflar tek galeridir: hangisine dokunulursa tam ekran
// görüntüleyici oradan açılır ve hepsi arasında geçilir. Kapak yoksa ilk
// fotoğraf kapak yerine geçer ve küçük resimlerde tekrarlanmaz.

type Props = { name: string; coverImageUrl: string | null; photos: PrivateSchoolPhoto[] };

export function PhotoGallery({ name, coverImageUrl, photos }: Props) {
  const viewer = useRef<PhotoViewerHandle>(null);
  const all = [
    ...(coverImageUrl ? [{ id: "kapak", src: coverImageUrl, alt: `${name} kapak görseli` }] : []),
    ...photos.map((photo) => ({ id: photo.id, src: photo.imageUrl, alt: photo.altText ?? `${name} fotoğrafı` })),
  ];
  if (all.length === 0) return null;
  const [hero, ...rest] = all;

  return (
    <>
      <figure className="mt-8 overflow-hidden rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-brass-tint)] focus-within:ring-4 focus-within:ring-[var(--ilan-ring)]">
        <button type="button" aria-haspopup="dialog" onClick={() => viewer.current?.open(0)} className="block w-full cursor-zoom-in focus-visible:outline-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero.src} alt={hero.alt} className="aspect-[16/9] w-full object-cover md:aspect-[21/9]" />
        </button>
      </figure>

      {rest.length > 0 && (
        <ul aria-label="Fotoğraflar" className="ilan-snap -mx-6 mt-3 flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto px-6 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
          {rest.map((photo, index) => (
            <li key={photo.id} className="w-[72%] shrink-0 snap-start sm:w-[40%] md:w-auto">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => viewer.current?.open(index + 1)}
                className={`block w-full cursor-zoom-in overflow-hidden rounded-xl ${ILAN_FOCUS}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.alt}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full border border-[var(--ilan-line)] object-cover transition-transform duration-300 hover:scale-[1.02] motion-reduce:transition-none"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <PhotoViewer ref={viewer} photos={all} name={name} />
    </>
  );
}
