// Okul türü aileleri: ana sayfadaki dağılım için. Türler listede renklendirilmez;
// satırda öne çıkan okulun adıdır (sahibinin kararı, 2026-12-24).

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

export function schoolTypeFamily(type: string): SchoolTypeFamily | null {
  return FAMILY_BY_TYPE.get(type) ?? null;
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
