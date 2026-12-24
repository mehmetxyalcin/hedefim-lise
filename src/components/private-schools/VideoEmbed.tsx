"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { ILAN_FOCUS } from "./styles";

// Tanıtım videosu: YouTube oynatıcısı ziyaretçi tıklayana kadar yüklenmez
// (çerez ve ağır betik yok). Oynatıcı youtube-nocookie alan adından gelir.
export function VideoEmbed({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-ink)]">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className={`group absolute inset-0 h-full w-full ${ILAN_FOCUS}`}
          aria-label={`Videoyu oynat: ${title}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover opacity-85" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--ilan-panel)] text-[var(--ilan-ink)] shadow-lg transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none">
              <Play aria-hidden="true" className="ml-1 h-7 w-7 fill-current" />
            </span>
          </span>
          <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-[13px] text-white">Oynatınca YouTube açılır</span>
        </button>
      )}
    </div>
  );
}
