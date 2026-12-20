import { getSiteUrl } from "@/lib/site";

// /robots.txt — Next'in robots.ts konvansiyonu Content-Signal satırını
// desteklemediği için düz metin olarak burada üretilir.
//
// Kapatılanlar tarama bütçesi değil, mahremiyet ve anlamsızlık gerekçeli:
// admin yüzeyleri ve oturum uçları zaten kimlik doğrulama arkasında, arama
// motorunun oraya girmesinin bir karşılığı yok; /tercihlerim ise listeyi
// tarayıcıda (localStorage) tuttuğu için bot yalnızca boş bir sayfa görür.
// /soru-cevap/takip/ adresleri kişiye özel takip anahtarı taşır; sayfa zaten
// noindex, burada taranması da kapatılır.
//
// /okullar'ın filtre parametreleri (ilce, tur, yuzdelik_min...) kasıtlı olarak
// AÇIK bırakıldı: sayfa zaten `canonical: "/okullar"` veriyor, yani kombinasyonlar
// tek adrese toplanıyor. Burada da kapatmak paylaşılan filtreli bağlantıların
// taranmasını engellerdi.
//
// Content-Signal (contentsignals.org): içerik arama, yapay zekâ yanıtları ve
// model eğitimi için kullanılabilir — site sahibinin kararı (2026-12-21).
const DISALLOW = ["/admin", "/login", "/auth/", "/api/", "/tercihlerim", "/soru-cevap/takip/"];

export const dynamic = "force-static";

export function GET() {
  const body = [
    "User-Agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
    "Allow: /",
    ...DISALLOW.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${new URL("/sitemap.xml", getSiteUrl()).toString()}`,
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
