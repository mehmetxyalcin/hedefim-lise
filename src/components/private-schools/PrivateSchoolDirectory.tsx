"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { PrivateSchoolCard as Card } from "@/types/privateSchool";
import { PrivateSchoolCard } from "./PrivateSchoolCard";
import { ILAN_FOCUS } from "./styles";

// Liste: sıra sunucuda her istekte karıştırılır (ödemeye göre değil). İlçe
// süzgeci yalnız birden fazla ilçe varsa görünür.
export function PrivateSchoolDirectory({ schools }: { schools: Card[] }) {
  const [district, setDistrict] = useState("");
  const districts = [...new Set(schools.map((school) => school.district))].sort((a, b) => a.localeCompare(b, "tr"));
  const visible = district ? schools.filter((school) => school.district === district) : schools;

  return (
    <div>
      {districts.length > 1 && (
        <div role="group" aria-label="İlçeye göre süz" className="mb-6 flex flex-wrap gap-2">
          {["", ...districts].map((value) => {
            const active = district === value;
            return (
              <button
                key={value || "tum"}
                type="button"
                aria-pressed={active}
                onClick={() => setDistrict(value)}
                className={cn(
                  "min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  active
                    ? "border-[var(--ilan-ink)] bg-[var(--ilan-ink)] text-[var(--ilan-panel)]"
                    : "border-[var(--ilan-line)] bg-[var(--ilan-panel)] text-[var(--ilan-ink-soft)] hover:border-[var(--ilan-ink)]/50",
                  ILAN_FOCUS,
                )}
              >
                {value || "Tüm ilçeler"}
              </button>
            );
          })}
        </div>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((school) => (
          <li key={school.id} className="min-w-0">
            <PrivateSchoolCard school={school} source="list_impression" />
          </li>
        ))}
      </ul>
    </div>
  );
}
