import Image from "next/image";
import mark from "@/app/icon.svg";

/**
 * Hedefim Lise işareti (flamalı H). Sekme simgesiyle aynı dosyadan gelir; yönetim
 * panelinden logo yüklenmemişse üst menüde ve altbilgide bu görünür.
 * Yanında her zaman site adı yazdığı için alt metni boştur.
 */
export function BrandMark({ size, eager }: { size: number; eager?: boolean }) {
  return (
    <Image
      src={mark}
      alt=""
      width={size}
      height={size}
      loading={eager ? "eager" : "lazy"}
      className="shrink-0"
    />
  );
}
