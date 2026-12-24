"use client";

import Image from "next/image";
import { useRef } from "react";
import { ZoomIn } from "lucide-react";
import { PhotoViewer, type PhotoViewerHandle } from "@/components/ui/PhotoViewer";
import { cn } from "@/lib/cn";
import { FOCUS } from "./doc-styles";

// Okulun fotoğrafı sayfada küçük, çerçeveli bir künye resmi olarak durur;
// tıklanınca tam ekran görüntüleyici (PhotoViewer) açılır.

type Props = {
  images: string[];
  name: string;
};

export function SchoolPhoto({ images, name }: Props) {
  const viewer = useRef<PhotoViewerHandle>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => viewer.current?.open(0)}
        aria-label={`Fotoğrafı büyüt: ${name}`}
        aria-haspopup="dialog"
        className={cn(
          "group relative block w-24 shrink-0 rounded-xl border border-[var(--line)] bg-[var(--doc-panel)] p-1 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-[var(--accent)]/40 hover:shadow-md sm:w-32 lg:w-36",
          FOCUS,
        )}
      >
        <span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-[var(--doc-ground)]">
          <Image
            src={images[0]}
            alt=""
            fill
            sizes="(min-width: 1024px) 144px, (min-width: 640px) 128px, 96px"
            className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
            loading="eager"
          />
        </span>
        <span
          aria-hidden
          className="absolute right-2 bottom-2 flex h-6 w-6 items-center justify-center rounded-md bg-[var(--doc-panel)]/95 text-[var(--ink)] shadow-sm transition-colors group-hover:bg-[var(--accent)] group-hover:text-white"
        >
          <ZoomIn className="h-3.5 w-3.5" strokeWidth={2.25} />
        </span>
      </button>

      <PhotoViewer ref={viewer} photos={images.map((src) => ({ src, alt: name }))} name={name} />
    </>
  );
}
