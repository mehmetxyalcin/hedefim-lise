"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { istanbulToday, PRIVATE_SCHOOLS_PATH, shuffle, STRIP_LIMIT } from "@/lib/private-schools";
import type { PrivateSchoolCard as Card } from "@/types/privateSchool";
import { AdTag } from "./AdTag";
import { PrivateSchoolCard } from "./PrivateSchoolCard";
import { ILAN_FOCUS } from "./styles";

// "Reklam · Özel okullar" şeridi (ana sayfa ve /okullar). Veri tarayıcıda
// alınır: ana sayfa 24 saat önbellekte kalsa da başlangıç günü gelen reklam
// bir dakika içinde görünür. Yayında okul yoksa ya da veri gelmezse şerit hiç
// çizilmez. Sıra her ziyarette değişir; ödemeye göre değildir.
export function PrivateSchoolStrip() {
  const [schools, setSchools] = useState<Card[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/ozel-okullar/serit", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { schools: [] }))
      .then((data: { schools?: Card[] }) => {
        const today = istanbulToday();
        const live = (data.schools ?? []).filter((school) => school.adEndsOn >= today);
        setSchools(shuffle(live).slice(0, STRIP_LIMIT));
      })
      .catch(() => setSchools([]));
    return () => controller.abort();
  }, []);

  if (!schools || schools.length === 0) return null;

  return (
    <section aria-labelledby="ozel-okullar-serit" className="ilan border-y border-[var(--ilan-line)] bg-[var(--ilan-paper)]">
      <div className="mx-auto max-w-6xl px-6 py-10 md:py-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <AdTag />
            <h2 id="ozel-okullar-serit" className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[var(--ilan-ink)]">
              Özel okullar
            </h2>
            <p className="mt-1 max-w-prose text-sm text-[var(--ilan-ink-soft)]">
              Hedefim Lise&apos;de tanıtım yapan özel liseler. Bilgiler okulların kendi beyanıdır.
            </p>
          </div>
          <Link
            href={PRIVATE_SCHOOLS_PATH}
            className={`inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-[var(--ilan-ink)] hover:underline ${ILAN_FOCUS}`}
          >
            Tümünü gör
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
        <ul className="ilan-snap -mx-6 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-4">
          {schools.map((school) => (
            <li key={school.id} className="w-[78%] min-w-0 shrink-0 snap-start sm:w-[46%] md:w-auto">
              <PrivateSchoolCard school={school} source="strip_impression" compact />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
