// Admin görsel yüklemeleri için tarayıcıda küçültme.
//
// Site görselleri optimize edilmeden sunuluyor (next.config: images.unoptimized),
// yani yüklenen dosya ziyaretçiye olduğu gibi gider. Ayrıca Server Action
// gövdesi ve `school-images` deposu 1 MB ile sınırlı. Seçilen görseli
// gönderilmeden önce makul bir boyuta indirip WebP'ye çeviriyoruz.

const SKIP_TYPES = new Set(["image/gif", "image/svg+xml"]);
// Bu boyutun altındaki ve zaten küçük ölçülü dosyalara dokunma.
const SMALL_ENOUGH_BYTES = 400 * 1024;

type ShrinkOptions = {
  /** Uzun kenarın en fazla kaç piksel olacağı. */
  maxDimension?: number;
  /** 0–1 arası WebP/JPEG kalitesi. */
  quality?: number;
};

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function shrinkImage(file: File, options: ShrinkOptions = {}): Promise<File> {
  const { maxDimension = 1920, quality = 0.82 } = options;
  if (!file.type.startsWith("image/") || SKIP_TYPES.has(file.type)) return file;

  const bitmap = await createImageBitmap(file);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (file.size <= SMALL_ENOUGH_BYTES && longest <= maxDimension) return file;

    const scale = Math.min(1, maxDimension / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // WebP kodlamayı desteklemeyen tarayıcı PNG döndürür; o zaman JPEG'e düş.
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
    }
    if (!blob || blob.size >= file.size) return file;

    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^/.]+$/, "") || "gorsel";
    return new File([blob], `${baseName}.${ext}`, {
      type: blob.type,
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

/**
 * Dosya alanındaki seçili görseli küçültülmüş haliyle değiştirir.
 * İşlem sürerken alan geçersiz sayılır, böylece form yarım işle gönderilemez.
 * Herhangi bir hata olursa orijinal dosya yerinde kalır.
 */
export async function shrinkFileInput(
  input: HTMLInputElement,
  options?: ShrinkOptions,
): Promise<void> {
  const file = input.files?.[0];
  if (!file) return;

  input.setCustomValidity("Görsel hazırlanıyor, lütfen bir saniye bekleyin.");
  try {
    const smaller = await shrinkImage(file, options);
    // Bu arada başka bir dosya seçildiyse ona dokunma.
    if (smaller !== file && input.files?.[0] === file) {
      const transfer = new DataTransfer();
      transfer.items.add(smaller);
      input.files = transfer.files;
    }
  } catch {
    // Çözülemeyen görsel: orijinali gönderilsin, sunucu kendi kontrolünü yapar.
  } finally {
    input.setCustomValidity("");
  }
}
