// Okul türü renkleri: renk yalnız listeyi taramayı kolaylaştırır, tür adı her
// zaman yazılı kalır. Vermilyon burada kullanılmaz; o "senin yerin" demektir.
// Bütün metin/zemin çiftleri ≥4.5:1.

export type SchoolTypeFamily =
  | "anadolu"
  | "meslek"
  | "imam-hatip"
  | "ozel-egitim"
  | "cok-programli"
  | "fen-sosyal"
  | "sanat-spor";

const FAMILY_BY_TYPE = new Map<string, SchoolTypeFamily>([
  ["Anadolu Lisesi", "anadolu"],
  ["Anadolu Meslek Programı", "meslek"],
  ["Anadolu Teknik Programı", "meslek"],
  ["Anadolu Meslek ve Teknik Programı", "meslek"],
  ["Mesleki Eğitim Merkezi", "meslek"],
  ["Anadolu İmam Hatip Lisesi", "imam-hatip"],
  ["Özel Eğitim Uygulama Okulu (III. Kademe)", "ozel-egitim"],
  ["Özel Eğitim Meslek Lisesi (İşitme Engelliler)", "ozel-egitim"],
  ["Çok Programlı Anadolu Lisesi", "cok-programli"],
  ["Fen Lisesi", "fen-sosyal"],
  ["Sosyal Bilimler Lisesi", "fen-sosyal"],
  ["Güzel Sanatlar Lisesi", "sanat-spor"],
  ["Spor Lisesi", "sanat-spor"],
]);

const FAMILY_LABEL: Record<SchoolTypeFamily, string> = {
  anadolu: "Anadolu",
  meslek: "Mesleki ve teknik",
  "imam-hatip": "İmam hatip",
  "ozel-egitim": "Özel eğitim",
  "cok-programli": "Çok programlı",
  "fen-sosyal": "Fen ve sosyal bilimler",
  "sanat-spor": "Güzel sanatlar ve spor",
};

const FAMILY_CHIP: Record<SchoolTypeFamily, string> = {
  anadolu: "bg-[#d9e6fb] text-[#1d468f]",
  meslek: "bg-[#fdeab0] text-[#5c4300]",
  "imam-hatip": "bg-[#e1efcf] text-[#365a12]",
  "ozel-egitim": "bg-[#e4e6ee] text-[#3b4260]",
  "cok-programli": "bg-[#e6dffa] text-[#50329b]",
  "fen-sosyal": "bg-[#d3ebe5] text-[#075049]",
  "sanat-spor": "bg-[#f3dcee] text-[#74285f]",
};

export function schoolTypeFamily(type: string): SchoolTypeFamily | null {
  return FAMILY_BY_TYPE.get(type) ?? null;
}

/** Tür etiketinin zemin ve metin sınıfları; tanınmayan tür nötr kalır. */
export function schoolTypeChip(type: string): string {
  const family = schoolTypeFamily(type);
  return family ? FAMILY_CHIP[family] : "bg-slate-100 text-slate-700";
}

export type TypeCount = { label: string; count: number };

/** Okul sayısını tür ailesine göre toplar, çoktan aza sıralar. Tanınmayan
 *  türler "Diğer" satırına düşer ki toplam okul sayısıyla tutsun. */
export function countByFamily(types: string[]): TypeCount[] {
  const counts = new Map<string, number>();
  for (const type of types) {
    const family = schoolTypeFamily(type);
    const label = family ? FAMILY_LABEL[family] : "Diğer";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "tr"));
}
