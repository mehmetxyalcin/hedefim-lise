"use client";

import { useId, useState } from "react";
import { ExternalLink } from "lucide-react";
import { formatCoordinateInput, parseCoordinateInput, type SchoolCoordinates } from "@/lib/coordinates";
import { adminFocus, adminInput } from "@/components/admin/ui/styles";

// Okul konumu: tek alan, "enlem, boylam". Google Haritalar'ın sağ tık
// menüsündeki kopya biçimi doğrudan yapıştırılır. Yazılan değer geçerliyse
// "Haritada kontrol et" o noktayı açar; geçersizse kaydetmeden önce söyler.
// Kaydetmede aynı kural sunucuda tekrar uygulanır.

type Props = { coordinates?: SchoolCoordinates | null };

export function LocationField({ coordinates }: Props) {
  const [value, setValue] = useState(() => formatCoordinateInput(coordinates));
  // Hata, yazı sürerken değil alandan çıkınca görünür.
  const [left, setLeft] = useState(false);
  const helpId = useId();
  const errorId = useId();
  const parsed = parseCoordinateInput(value);
  const error = left && "error" in parsed ? parsed.error : null;
  const point = "coordinates" in parsed ? parsed.coordinates : null;

  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-admin-body">Konum (enlem, boylam)</span>
        <input
          name="location"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => setLeft(true)}
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="36.808095, 34.640089"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${errorId} ${helpId}` : helpId}
          className={`${adminInput} font-mono tabular-nums ${error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20" : ""}`}
        />
      </label>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <p id={helpId} className="max-w-prose text-xs text-admin-muted">
          Google Haritalar&apos;da okul binasına sağ tıklayın (telefonda basılı tutun); en üstteki
          sayılara tıklayınca kopyalanır, buraya yapıştırın. Boş bırakılırsa okul sayfasında
          harita gösterilmez.
        </p>
        {point && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${point.latitude},${point.longitude}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded text-xs font-semibold text-admin-accent hover:text-admin-accent-deep ${adminFocus}`}
          >
            Haritada kontrol et
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
