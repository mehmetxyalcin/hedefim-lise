import { getSiteUrl } from "@/lib/site";
import type { FooterSettings, SiteSettings } from "@/lib/site-settings";

// Yapay zekâ ajanları için makine okunur özetler: /llms.txt, ana sayfanın
// Markdown hâli (/index.md, Accept: text/markdown ile "/" da buraya düşer)
// ve ana sayfadaki JSON-LD. Hepsi aynı sayfa listesinden üretilir ki
// birbirleriyle ve sitemap ile çelişmesinler.

export const SITE_SUMMARY =
  "Mersin'deki ortaokul öğrencileri ve velileri için lise tercih rehberi: okullar, taban puan ve yüzdelik dilimleri, meslek alanları ve tercih süreci hakkında güvenilir bilgi.";

type KeyPage = { path: string; title: string; description: string };

const MAIN_PAGES: KeyPage[] = [
  { path: "/okullar", title: "Okullar", description: "Mersin'deki liseleri ilçe, okul türü ve meslek alanlarına göre inceleme; her okulun yüzdelik dilimi, puanı ve kontenjanı." },
  { path: "/istatistikler", title: "İstatistikler", description: "LGS ile öğrenci alan liselerin taban yüzdelik dilimleri, LGS puanları ve kontenjanları." },
  { path: "/alanlar", title: "Meslek alanları", description: "Mesleki ve teknik liselerdeki alanlar, beceriler ve kariyer yolları." },
  { path: "/soru-cevap", title: "Soru-Cevap", description: "Lise tercihi, yerleştirme ve nakil hakkında sık sorulan sorular ve yanıtları." },
  { path: "/blog", title: "Blog", description: "Tercih dönemi rehber yazıları." },
];

const ABOUT_PAGES: KeyPage[] = [
  { path: "/hakkinda", title: "Hakkında", description: "Projenin amacı ve kimin için olduğu." },
  { path: "/iletisim", title: "İletişim", description: "Okul bilgisi güncelleme, hata bildirimi, öneri." },
  { path: "/gizlilik", title: "Gizlilik Politikası", description: "KVKK aydınlatma metni." },
  { path: "/kullanim", title: "Kullanım Koşulları", description: "Bilgilerin doğruluğu, resmi kurumlarla ilişki ve sorumluluk." },
];

function abs(path: string) {
  return new URL(path, getSiteUrl()).toString();
}

function list(pages: KeyPage[]) {
  return pages.map((p) => `- [${p.title}](${abs(p.path)}): ${p.description}`).join("\n");
}

export function buildLlmsTxt() {
  return `# Hedefim Lise

> ${SITE_SUMMARY}

Site Türkçedir. Puan ve kontenjan verileri resmi yerleştirme sonuçlarından derlenir; Hedefim Lise resmi bir kurum değildir, kesin bilgi için Milli Eğitim Bakanlığı duyuruları esas alınır.

Bazı özel liseler sitede ücretli tanıtım yapar. Bu tanıtımlar "Tanıtım" etiketiyle ${abs("/ozel-okullar")} altında ayrı durur; bilgileri okulların kendi beyanıdır ve devlet okulu verilerini, sıralamayı ya da puanları etkilemez.

## Ana bölümler

${list(MAIN_PAGES)}

## Kurumsal

${list(ABOUT_PAGES)}

## Makine okunur

- [Sitemap](${abs("/sitemap.xml")}): tüm okul, alan, soru-cevap ve blog sayfaları
- [Blog RSS](${abs("/blog/rss.xml")}): blog yazıları akışı
- [Ana sayfa (Markdown)](${abs("/index.md")}): ana sayfanın Markdown özeti
`;
}

export function buildHomeMarkdown(footer: Pick<FooterSettings, "contact_email" | "address">) {
  const contact = [
    footer.contact_email ? `- E-posta: ${footer.contact_email}` : null,
    footer.address ? `- Konum: ${footer.address}` : null,
    `- İletişim sayfası: ${abs("/iletisim")}`,
  ]
    .filter(Boolean)
    .join("\n");

  return `# Hedefim Lise

${SITE_SUMMARY}

Adres: ${abs("/")}

## Neler var

${list(MAIN_PAGES)}

## Kurumsal

${list(ABOUT_PAGES)}

## İletişim

${contact}
`;
}

// Ana sayfa JSON-LD'si. Telefon ve sosyal profil (sameAs) yalnız sahibinin
// onayladığı veriden gelir; şimdilik ikisi de yok, uydurulmaz.
export function buildHomeJsonLd(site: Pick<SiteSettings, "site_title" | "logo_url">, footer: Pick<FooterSettings, "contact_email" | "contact_phone" | "address">) {
  const url = abs("/");
  const orgId = `${url}#organization`;
  const siteId = `${url}#website`;

  const organization: Record<string, unknown> = {
    "@type": "Organization",
    "@id": orgId,
    name: site.site_title,
    url,
    description: SITE_SUMMARY,
    areaServed: { "@type": "City", name: "Mersin" },
  };
  organization.logo = site.logo_url ?? abs("/apple-icon.png");
  if (footer.contact_email) organization.email = footer.contact_email;
  if (footer.contact_phone) organization.telephone = footer.contact_phone;
  if (footer.address) organization.address = footer.address;
  organization.contactPoint = {
    "@type": "ContactPoint",
    contactType: "customer support",
    url: abs("/iletisim"),
    availableLanguage: "tr",
    ...(footer.contact_email ? { email: footer.contact_email } : {}),
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      {
        "@type": "WebSite",
        "@id": siteId,
        name: site.site_title,
        url,
        inLanguage: "tr-TR",
        publisher: { "@id": orgId },
      },
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        name: site.site_title,
        url,
        description: SITE_SUMMARY,
        inLanguage: "tr-TR",
        isPartOf: { "@id": siteId },
        about: { "@id": orgId },
        significantLink: [...MAIN_PAGES, ...ABOUT_PAGES].map((p) => abs(p.path)),
      },
    ],
  };
}
