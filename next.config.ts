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

const nextConfig: NextConfig = {
  // Aynı depoda ikinci bir sunucu (ör. üretim `next start` açıkken `next dev`)
  // çalıştırılabilsin diye derleme dizini env ile ayrılabilir.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    // Hostinger'ın derleme sunucusunda yardımcı süreçler ana sürece
    // bağlanamadan kapanıyor (Turbopack'in PostCSS süreçleri). Üretim
    // derlemesi webpack ile (package.json) ve ana süreçte yapılır.
    webpackBuildWorker: false,
    // Server Action gövdesi varsayılan 1 MB; admin formları 5 MB'a kadar
    // görsel kabul ediyor (admin-form-validation). Multipart payı için 6 MB.
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  images: {
    remotePatterns,
    // Vercel görsel optimize kotası dolduğunda /_next/image 402 döndürerek
    // sağlam Supabase görsellerini kırık gösteriyor. Dosyaları doğrudan sun.
    unoptimized: true,
  },
};

export default nextConfig;
