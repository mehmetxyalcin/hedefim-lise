import type { Metadata } from "next";
import { connection } from "next/server";
import { AdTag } from "@/components/private-schools/AdTag";
import { PrivateSchoolDirectory } from "@/components/private-schools/PrivateSchoolDirectory";
import { getLivePrivateSchools } from "@/lib/private-schools-data";
import { PRIVATE_SCHOOLS_PATH, shuffle } from "@/lib/private-schools";
import { toCard } from "@/types/privateSchool";

const DESCRIPTION =
  "Mersin'deki özel liseleri tanıyın: programlar, kayıt ve burs bilgileri, iletişim.";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const live = (await getLivePrivateSchools()).length > 0;
  return {
    title: "Mersin özel liseleri (tanıtım)",
    description: DESCRIPTION,
    alternates: { canonical: PRIVATE_SCHOOLS_PATH },
    // Tanıtım yokken boş sayfa dizine girmesin.
    ...(live ? {} : { robots: { index: false, follow: true } }),
  };
}

// Her istekte okunur: sıra her ziyarette karıştırılır (ödemeye göre değil) ve
// reklam günü biten okul hemen düşer. Yayında okul yokken menü bağlantısı
// gizlenir; önbellekteki eski bir sayfadan gelen olursa kısa bir not görür.
export default async function OzelOkullarPage() {
  await connection();
  const schools = await getLivePrivateSchools();
  const cards = shuffle(schools).map(toCard);

  return (
    <div className="ilan min-h-screen bg-[var(--ilan-paper)]">
      <div className="mx-auto max-w-6xl px-6 pt-10 pb-16 md:pt-14">
        <header className="max-w-3xl">
          <AdTag />
          <h1 className="mt-3 font-display text-[2.25rem] leading-[1.05] font-extrabold tracking-tight text-[var(--ilan-ink)] md:text-5xl">
            Özel liseler
          </h1>
        </header>
        <div className="mt-10">
          {cards.length > 0 ? (
            <PrivateSchoolDirectory schools={cards} />
          ) : (
            <p className="max-w-prose rounded-2xl border border-dashed border-[var(--ilan-line)] bg-[var(--ilan-panel)] px-5 py-6 text-[var(--ilan-ink-soft)]">
              Şu anda tanıtım yapan özel okul yok.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
