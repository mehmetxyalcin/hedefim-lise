import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { TypeCount } from "@/lib/school-type-tone";

// Kılavuz dizini grameri: ikon karosu yerine mono bölüm kodu + Archivo başlık.
// Birincil araç: tercih robotu (okul filtreleme). Bölümün baskın kartı.
const primary = {
  href: "/okullar",
  code: "01",
  title: "Akıllı Tercih Robotu",
  description:
    "Yüzdelik diliminize, ikamet ettiğiniz ilçeye ve aradığınız fiziksel imkanlara en uygun liseyi saniyeler içinde bulun.",
  cta: "Tercih robotunu aç",
};

// Destekleyici araçlar.
const secondary = [
  {
    href: "/alanlar",
    surface: "bg-[var(--teal)] text-white",
    muted: "text-[var(--teal-tint)]",
    code: "02 — alan rehberi",
    title: "Meslek Alanlarını Keşfet",
    description:
      "Hangi meslek lisesinde hangi bölümler var? İlgi ve yeteneklerinize en uygun mesleki alanları detaylıca inceleyin.",
  },
  {
    href: "/okullar",
    surface: "bg-[var(--teal-tint)] text-[var(--ink)]",
    muted: "text-[var(--ink-soft)]",
    code: "03 — proje okulları",
    title: "Proje Okullarını Tanı",
    description:
      "Akademik başarısı yüksek, özel eğitim programları uygulayan ve proje yürüten okulları yakından tanıyın.",
  },
];

type FeatureSectionProps = {
  schoolCount?: number | null;
  districtCount?: number | null;
  typeCounts?: TypeCount[];
  latestYear?: number | null;
};

export function FeatureSection({
  schoolCount = null,
  districtCount = null,
  typeCounts = [],
  latestYear = null,
}: FeatureSectionProps) {
  // Kanıt figürleri artık burada: baskın kartın boşluğunu doldurur ve sayılar
  // soyut bir bant yerine tanıttıkları aracın kanıtı olarak okunur.
  const hasStats = schoolCount != null && districtCount != null;

  return (
    <div className="border-t border-[var(--line)] pt-16 pb-16">
      <div className="container mx-auto max-w-6xl px-6">
        <div className="mb-10 max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink)] md:text-4xl">
            Tercih sürecinizi kolaylaştıran araçlar
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-[var(--ink-soft)]">
            Hedeflerinize en uygun liseyi bulmanız için ihtiyacınız olan tüm
            veriler ve rehberlik araçları tek bir yerde toplandı.
          </p>
        </div>

        {/* Asimetrik bento: baskın birincil araç + iki destekleyici kart */}
        <div className="grid gap-5 md:grid-cols-3 md:grid-rows-2">
          {/* Baskın kart */}
          <Link
            href={primary.href}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-sun p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 md:col-span-2 md:row-span-2 md:p-10"
          >
            <div className="absolute top-0 right-0 p-6 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <ArrowUpRight className="h-6 w-6 text-[var(--ink)]" />
            </div>

            <div>
              <p className="font-display text-[13px] font-bold uppercase tracking-[0.06em] text-sun-ink">
                {primary.code} — birincil araç
              </p>
              <h3 className="mt-4 mb-3 font-display text-2xl font-extrabold tracking-tight text-[var(--ink)] md:text-3xl">
                {primary.title}
              </h3>
              <p className="max-w-xl text-lg leading-relaxed text-sun-ink">
                {primary.description}
              </p>
            </div>

            {typeCounts.length > 0 && <TypeBars rows={typeCounts} />}

            {/* Kanıt + eylem tek blok: kartın boşluğu tek bir nefes olarak kalsın,
                sayılarla CTA arasında ikinci bir boşluk açılmasın. */}
            <div className="mt-10">
              {hasStats && (
                <dl className="grid grid-cols-2 gap-x-8 gap-y-8 border-t border-[var(--ink)]/20 pt-8 sm:grid-cols-3">
                  <Figure value={schoolCount} label="aktif lise kaydı" />
                  <Figure value={districtCount} label="ilçe kapsanıyor" />
                  {latestYear != null && (
                    <Figure value={latestYear} label="yerleştirme verisi" />
                  )}
                </dl>
              )}

              <div className="mt-8 flex items-center gap-1.5 font-display text-sm font-bold tracking-wide text-[var(--ink)] transition-all group-hover:gap-2.5">
                {primary.cta}
                <ArrowRight className="h-4 w-4" />
              </div>
            </div>
          </Link>

          {/* Destekleyici kartlar */}
          {secondary.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className={`group relative flex flex-col overflow-hidden rounded-2xl p-8 shadow-sm transition-all duration-300 hover:-translate-y-1 ${card.surface}`}
            >
              <div className="absolute top-0 right-0 p-6 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                <ArrowUpRight className="h-6 w-6" />
              </div>
              <p className={`font-display text-[13px] font-bold uppercase tracking-[0.06em] ${card.muted}`}>
                {card.code}
              </p>
              <h3 className="mt-4 mb-3 font-display text-xl font-bold tracking-tight">
                {card.title}
              </h3>
              <p className={`mb-8 flex-grow leading-relaxed ${card.muted}`}>
                {card.description}
              </p>
              <div className="flex items-center gap-1.5 font-display text-sm font-bold tracking-wide transition-all group-hover:gap-2.5">
                Daha Fazla
                <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          ))}
        </div>

        {/* Muafiyet notu — bölümün dipnotu; tıklanabilir kartın içine girmez. */}
        <p className="mt-8 max-w-2xl text-[15px] leading-relaxed text-[var(--ink-faint)]">
          Bağımsız bir rehberdir; bilgiler yalnızca bilgilendirme amaçlıdır ve
          resmi MEB kaynaklarından teyit edilmelidir.
        </p>
      </div>
    </div>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col">
      <dt className="order-2 mt-2 font-display text-[13px] uppercase tracking-[0.06em] text-sun-ink">
        {label}
      </dt>
      <dd className="tabular order-1 font-display text-4xl font-extrabold leading-none tracking-tight text-[var(--ink)] md:text-5xl">
        {value}
      </dd>
    </div>
  );
}

// Okul türü dağılımı: kartın ortasındaki boşluk yerine gerçek veri. Çubuklar en
// kalabalık türe göre ölçeklenir; sayı her satırda yazılıdır.
function TypeBars({ rows }: { rows: TypeCount[] }) {
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ul aria-label="Okul türlerine göre lise sayısı" className="mt-8 space-y-2.5">
      {rows.map((row) => (
        <li
          key={row.label}
          className="grid grid-cols-[8.5rem_minmax(0,1fr)_2rem] items-center gap-x-3 font-display text-sm font-semibold text-[var(--ink)] sm:grid-cols-[11rem_minmax(0,1fr)_2rem]"
        >
          <span className="leading-tight">{row.label}</span>
          <span aria-hidden="true" className="h-2.5 rounded-full bg-[var(--ink)]/10">
            <span
              className="block h-full min-w-1 rounded-full bg-[var(--ink)]"
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </span>
          <span className="tabular text-right font-extrabold">{row.count}</span>
        </li>
      ))}
    </ul>
  );
}
