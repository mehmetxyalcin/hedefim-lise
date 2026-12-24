"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { PRIVATE_SCHOOLS_PATH } from "@/lib/private-schools";
import type { PrivateSchoolCard as Card } from "@/types/privateSchool";
import { AdTag } from "./AdTag";
import { useImpression } from "./ad-events";
import { ILAN_FOCUS, ILAN_MICRO } from "./styles";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 2)
    .map((word) => word[0].toLocaleUpperCase("tr-TR"))
    .join("");
}

type Props = { school: Card; source: "strip_impression" | "list_impression"; compact?: boolean };

export function PrivateSchoolCard({ school, source, compact = false }: Props) {
  const ref = useImpression<HTMLElement>(school.id, source);
  return (
    <article
      ref={ref}
      className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-panel)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--ilan-ink)]/40 hover:shadow-[0_6px_24px_-12px_rgba(29,26,22,0.35)]"
    >
      <div className={cn("relative overflow-hidden bg-[var(--ilan-brass-tint)]", compact ? "aspect-[16/9]" : "aspect-[16/10]")}>
        {school.coverImageUrl ? (
          // Görseller optimize edilmeden sunuluyor (next.config images.unoptimized).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={school.coverImageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div aria-hidden="true" className="flex h-full items-center justify-center font-display text-5xl font-extrabold tracking-tight text-[var(--ilan-brass)]/70">
            {initials(school.name)}
          </div>
        )}
        <AdTag tone="paper" className="absolute top-3 left-3" />
      </div>
      <div className={cn("flex flex-1 flex-col", compact ? "p-4" : "p-5")}>
        {school.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={school.logoUrl}
            alt=""
            loading="lazy"
            className={cn(
              // relative: kapak kutusu konumlu; logo onun üstünde çizilsin.
              "relative mb-3 rounded-xl border border-[var(--ilan-line)] bg-[var(--ilan-panel)] object-contain p-1 shadow-sm",
              compact ? "-mt-10 h-12 w-12" : "-mt-12 h-14 w-14",
            )}
          />
        )}
        <p className={cn(ILAN_MICRO, "truncate")}>
          {school.district}
          {school.programs.length > 0 && ` · ${school.programs.slice(0, compact ? 1 : 2).join(" · ")}`}
        </p>
        <h3 className={cn("mt-1.5 font-display leading-tight font-extrabold tracking-tight text-[var(--ilan-ink)]", compact ? "text-lg" : "text-xl")}>
          <Link
            href={`${PRIVATE_SCHOOLS_PATH}/${school.slug}`}
            className={cn("rounded-sm after:absolute after:inset-0 after:content-['']", ILAN_FOCUS)}
          >
            {school.name}
          </Link>
        </h3>
        {school.summary && !compact && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--ilan-ink-soft)]">{school.summary}</p>}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-[var(--ilan-ink)]">
          Okulu incele
          <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </span>
      </div>
    </article>
  );
}
