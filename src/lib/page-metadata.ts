// Kendi görseli olmayan sayfaların paylaşım görseli. Bir sayfa openGraph
// tanımlayınca kök yerleşiminki bütünüyle düşer; bu yüzden her sayfa ekler.
export const DEFAULT_SHARE_IMAGE = {
  url: "/paylasim.png",
  width: 1200,
  height: 630,
  alt: "Hedefim Lise: Mersin liselerini tek bir ölçekte gör",
};

// Aynı adlı okullar var (ör. Akdeniz ve Tarsus'ta "Atatürk Anadolu Lisesi").
// İlçe adı okulun adında zaten geçiyorsa yinelenmez.
export function schoolTitle(name: string, district: string | null) {
  if (!district) return name;
  const lower = (value: string) => value.toLocaleLowerCase("tr");
  return lower(name).includes(lower(district)) ? name : `${name}, ${district}`;
}

// Listede olmayan sayfa numarası ilk sayfaya döner; süzgeçler korunur.
export function parsePageNumber(raw: string | undefined) {
  return /^\d{1,6}$/.test(raw ?? "") ? Math.max(Number(raw), 1) : 1;
}

export function firstPagePath(path: string, params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== "sayfa" && typeof value === "string" && value) query.set(key, value);
  }
  return query.size > 0 ? `${path}?${query}` : path;
}
