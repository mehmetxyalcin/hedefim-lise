import { isValidDate } from "@/lib/private-schools";

/** Rapor aralığı: geçersiz ya da ters girilirse reklam dönemi (bugünle sınırlı). */
export function reportRange(
  raw: { baslangic?: string; bitis?: string },
  ad: { adStartsOn: string; adEndsOn: string },
  today: string,
): { from: string; to: string } {
  const fallbackTo = ad.adEndsOn < today ? ad.adEndsOn : today;
  const fallbackFrom = ad.adStartsOn <= fallbackTo ? ad.adStartsOn : fallbackTo;
  const from = raw.baslangic && isValidDate(raw.baslangic) ? raw.baslangic : fallbackFrom;
  const to = raw.bitis && isValidDate(raw.bitis) ? raw.bitis : fallbackTo;
  if (to < from) return { from: fallbackFrom, to: fallbackTo };
  // En fazla ~13 ay (tablo satır sınırı).
  const maxFrom = new Date(Date.parse(`${to}T00:00:00Z`) - 399 * 86_400_000).toISOString().slice(0, 10);
  return { from: from < maxFrom ? maxFrom : from, to };
}
