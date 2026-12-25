import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const remotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  {
    protocol: "https",
    hostname: "images.unsplash.com",
    pathname: "/**",
  },
];

if (supabaseUrl) {
  const { hostname } = new URL(supabaseUrl);
  remotePatterns.push({
    protocol: "https",
    hostname,
    pathname: "/storage/v1/object/public/**",
  });
}

const isDev = process.env.NODE_ENV !== "production";
const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : "";

// Zorunlu: listede olmayan kaynağı tarayıcı engeller. Yeni bir dış kaynak
// (betik, bağlantı, çerçeve) eklenirse alan adı buraya da yazılmalı.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin} https://*.google-analytics.com https://*.google.com https://www.googletagmanager.com${isDev ? " ws:" : ""}`.replace(/\s+/g, " "),
  // Özel okul tanıtım videosu (yalnız tıklanınca yüklenir).
  "frame-src https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // Hostinger bunu yalnız site kendi CSP'sini göndermediğinde ekliyor.
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Next, sabit sayfalara "stale-while-revalidate" (~1 yıl) koyar. Tarayıcı
      // bunu kendine de uygular: yeni yayından sonra eski sürümün sayfa verisini
      // verir, o da artık sunucuda olmayan kod parçalarını ister. Sayfalar her
      // seferinde sorulsun (değişmediyse ETag ile 304). Sunucudaki ISR etkilenmez.
      // Dosyalar (_next, .xml, .png...), yönetim ve kişiye özel sayfalar hariç.
      {
        source: "/((?!_next/|admin|api/|auth/|login|soru-cevap/takip|.*\\.).*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
      // RFC 8288: ajanlara ana sayfanın makine okunur karşılıklarını duyur.
      // Vary: aynı adres Accept'e göre HTML ya da Markdown döner.
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value:
              '</llms.txt>; rel="alternate"; type="text/plain"; title="llms.txt", </index.md>; rel="alternate"; type="text/markdown", </sitemap.xml>; rel="sitemap"; type="application/xml"',
          },
          { key: "Vary", value: "Accept" },
        ],
      },
    ];
  },
  // Aynı depoda ikinci bir sunucu (ör. üretim `next start` açıkken `next dev`)
  // çalıştırılabilsin diye derleme dizini env ile ayrılabilir.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    // Özel okul formu tek gönderimde kapak, logo ve 10 fotoğraf taşır (depo
    // dosya başına en fazla 1 MB alır). /admin istekleri proxy.ts'ten geçtiği
    // için iki sınır birlikte yükselmeli.
    serverActions: { bodySizeLimit: "13mb" },
    proxyClientMaxBodySize: "13mb",
    // Hostinger'ın derleme sunucusunda yardımcı süreçler ana sürece
    // bağlanamadan kapanıyor (Turbopack'in PostCSS süreçleri). Üretim
    // derlemesi webpack ile (package.json) ve ana süreçte yapılır.
    webpackBuildWorker: false,
  },
  images: {
    remotePatterns,
    // Vercel görsel optimize kotası dolduğunda /_next/image 402 döndürerek
    // sağlam Supabase görsellerini kırık gösteriyor. Dosyaları doğrudan sun.
    unoptimized: true,
  },
};

export default nextConfig;
