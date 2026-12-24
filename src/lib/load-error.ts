// Bir sayfa yenilemesinin düzelttiği hata aileleri:
// - Yeni sürüm yayına girdiğinde açık kalan sekme, artık sunucuda olmayan eski
//   bir kod parçasını ister.
// - Aynı durumun öbür yüzü: webpack parçaları numarayla tanır ve numaralar
//   sürümler arasında aynı kalır. Eski sürümün parçası ya da sayfa verisi yeni
//   yükleyiciyle karşılaşınca modül bulunamaz ve hata yükleyicinin içinde çıkar:
//   "l[e] is not a function" (2026-10-06) veya "Cannot read properties of
//   undefined (reading 'call')" (2026-12-24). Metin tarayıcıya göre değiştiği
//   için yığının ilk satırına bakılır: webpack-*.js.
// - Sayfa verisi akarken bağlantı kopar (telefonda sık): Safari "Load failed",
//   Chrome "Failed to fetch" / "network error", Firefox "NetworkError" der.
const LOAD_ERROR =
  /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i;
const NETWORK_ERROR =
  /Load failed|Failed to fetch|NetworkError|network error|network connection was lost|Error in input stream/i;
const WEBPACK_RUNTIME = /\/_next\/static\/chunks\/webpack-[\w-]+\.js/;

// Yığının ilk satırı: hatanın hangi dosyada ve konumda çıktığı. Üretimde dosya
// adı yayındaki parçanın adıdır; o parça indirilip konumuna bakılabilir.
export function firstFrame(error: Error) {
  const line = error.stack
    ?.split("\n")
    .map((l) => l.trim())
    .find((l) => /https?:\/\/|\.js:\d+/.test(l));
  return line ? line.replace(/^at\s+/, "").slice(0, 200) : null;
}

export function isLoadError(error: Error) {
  const message = error.message ?? "";
  if (error.name === "ChunkLoadError" || LOAD_ERROR.test(message)) return true;
  if (error.name !== "TypeError") return false;
  if (NETWORK_ERROR.test(message)) return true;
  // Uygulama kodundaki TypeError burada sayılmaz: yalnız yükleyicide çıkan.
  return WEBPACK_RUNTIME.test(firstFrame(error) ?? "");
}
