import Link from "next/link";
import { ArrowLeft, MapPin } from "lucide-react";
import { SchoolMap } from "@/components/school/SchoolMap";
import { directionLinks } from "@/lib/school-detail";
import { formatPhone, instagramHandle, PRIVATE_SCHOOLS_PATH, safeWebsite, whatsappLink, youtubeId } from "@/lib/private-schools";
import type { PrivateSchool } from "@/types/privateSchool";
import { AdTag } from "./AdTag";
import { ContactActions, PageViewBeacon, StickyContactBar, type ContactLinks } from "./ContactActions";
import { IlanBody } from "./IlanBody";
import { VideoEmbed } from "./VideoEmbed";
import { ILAN_FOCUS, ILAN_LINK, ILAN_MICRO, ILAN_PANEL } from "./styles";

// Özel okulun tanıtım sayfası (.ilan dünyası). Devlet okulu sayfasından
// bilinçli olarak ayrı: puan, yüzdelik, OBP ve "Tercihlerime ekle" yok. Boş
// bölümler başlığıyla birlikte gizlenir. Panel önizlemesi de bunu kullanır
// (preview: sayaç ve yapılandırılmış veri yok).

function contactLinks(school: PrivateSchool): ContactLinks {
  const handle = school.instagram ? instagramHandle(school.instagram) : null;
  return {
    phone: school.phone ? { href: `tel:${school.phone}`, label: formatPhone(school.phone) } : null,
    whatsapp: school.whatsapp ? whatsappLink(school.whatsapp) : null,
    website: school.website ? safeWebsite(school.website) : null,
    email: school.email,
    instagram: handle ? { href: `https://www.instagram.com/${handle}/`, handle } : null,
    directions: school.coordinates ? directionLinks(school.coordinates).google : null,
  };
}

function facilityFacts(school: PrivateSchool): string[] {
  const facts: string[] = [];
  if (school.hasTransport !== null) facts.push(school.hasTransport ? "Servis var" : "Servis yok");
  if (school.hasMeals !== null) facts.push(school.hasMeals ? "Yemek var" : "Yemek yok");
  if (school.hasBoarding !== null) facts.push(school.hasBoarding ? "Yatılı kısım var" : "Yatılı kısım yok");
  return facts;
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-[var(--ilan-line)] pt-8">
      <h2 id={id} className="font-display text-[1.375rem] leading-tight font-extrabold tracking-tight text-[var(--ilan-ink)] md:text-2xl">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function jsonLd(school: PrivateSchool, url: string) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "School",
    name: school.name,
    url,
    address: {
      "@type": "PostalAddress",
      ...(school.address ? { streetAddress: school.address } : {}),
      addressLocality: school.district,
      addressRegion: "Mersin",
      addressCountry: "TR",
    },
  };
  if (school.summary) data.description = school.summary;
  if (school.phone) data.telephone = school.phone;
  if (school.coverImageUrl) data.image = school.coverImageUrl;
  if (school.coordinates) data.geo = { "@type": "GeoCoordinates", latitude: school.coordinates.latitude, longitude: school.coordinates.longitude };
  const site = school.website ? safeWebsite(school.website) : null;
  if (site) data.sameAs = [site];
  // "<" kaçışı: metin içindeki </script> dizisi betiği kapatamaz.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

type Props = { school: PrivateSchool; preview?: boolean; canonicalUrl?: string };

export function PrivateSchoolPage({ school, preview = false, canonicalUrl }: Props) {
  const links = contactLinks(school);
  const hero = school.coverImageUrl ?? school.photos[0]?.imageUrl ?? null;
  const gallery = school.coverImageUrl ? school.photos : school.photos.slice(1);
  const video = school.videoUrl ? youtubeId(school.videoUrl) : null;
  const facts = facilityFacts(school);
  const directions = school.coordinates ? directionLinks(school.coordinates) : null;
  const hasAdmission = Boolean(school.admissionNote || school.scholarshipNote);
  const hasFacilities = Boolean(school.facilitiesNote || facts.length > 0 || school.languages.length > 0);

  return (
    <div className="ilan min-h-screen bg-[var(--ilan-paper)]">
      {!preview && <PageViewBeacon school={school.id} />}
      {!preview && canonicalUrl && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(school, canonicalUrl) }} />
      )}

      {/* Reklam şeridi: sayfanın en üstünde, kaydırmadan görünür. */}
      <div className="border-b border-[var(--ilan-line)] bg-[var(--ilan-panel)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-6 py-2.5 text-[13px] text-[var(--ilan-ink-soft)]">
          <AdTag />
          <span>Ücretli tanıtım. Bilgiler okulun kendi beyanıdır; kayıt öncesinde okulla doğrulayın.</span>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 pt-6 pb-16 md:pt-8">
        <Link href={PRIVATE_SCHOOLS_PATH} className={`inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-[var(--ilan-ink-soft)] hover:text-[var(--ilan-ink)] ${ILAN_FOCUS}`}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Özel okullar
        </Link>

        <header className="mt-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="flex items-start gap-4">
            {school.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={school.logoUrl}
                alt={`${school.name} logosu`}
                className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-panel)] object-contain p-1.5 md:h-20 md:w-20"
              />
            )}
            <div>
              <p className={ILAN_MICRO}>
                Özel lise · {school.district}
              </p>
              <h1 className="mt-1.5 font-display text-[2rem] leading-[1.05] font-extrabold tracking-tight text-balance text-[var(--ilan-ink)] md:text-[2.75rem]">
                {school.name}
              </h1>
              {school.summary && <p className="mt-3 max-w-[60ch] text-[1.0625rem] leading-relaxed text-[var(--ilan-ink-soft)]">{school.summary}</p>}
            </div>
          </div>
        </header>

        <div className="mt-6">
          <ContactActions school={school.id} links={links} preview={preview} />
        </div>

        {hero && (
          <figure className="mt-8 overflow-hidden rounded-2xl border border-[var(--ilan-line)] bg-[var(--ilan-brass-tint)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero} alt={`${school.name} kapak görseli`} className="aspect-[16/9] w-full object-cover md:aspect-[21/9]" />
          </figure>
        )}

        {gallery.length > 0 && (
          <ul aria-label="Fotoğraflar" className="ilan-snap -mx-6 mt-3 flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto px-6 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
            {gallery.map((photo) => (
              <li key={photo.id} className="w-[72%] shrink-0 snap-start sm:w-[40%] md:w-auto">
                <a href={photo.imageUrl} target="_blank" rel="noopener" className={`block overflow-hidden rounded-xl ${ILAN_FOCUS}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.imageUrl}
                    alt={photo.altText ?? `${school.name} fotoğrafı`}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full border border-[var(--ilan-line)] object-cover transition-transform duration-300 hover:scale-[1.02] motion-reduce:transition-none"
                  />
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-10">
            {school.description && (
              <Section id="hakkinda" title="Okul hakkında">
                <IlanBody source={school.description} />
              </Section>
            )}

            {video && (
              <Section id="video" title="Tanıtım videosu">
                <VideoEmbed id={video} title={`${school.name} tanıtım videosu`} />
              </Section>
            )}

            {school.programs.length > 0 && (
              <Section id="programlar" title="Programlar">
                <ul className="flex flex-wrap gap-2">
                  {school.programs.map((program) => (
                    <li key={program} className="rounded-full border border-[var(--ilan-line)] bg-[var(--ilan-panel)] px-3.5 py-1.5 text-sm font-medium text-[var(--ilan-ink)]">
                      {program}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {hasAdmission && (
              <Section id="kayit" title="Kayıt ve burs">
                <div className="space-y-6">
                  {school.admissionNote && (
                    <div>
                      <h3 className={ILAN_MICRO}>Kayıt</h3>
                      <IlanBody source={school.admissionNote} className="mt-2" />
                    </div>
                  )}
                  {school.scholarshipNote && (
                    <div>
                      <h3 className={ILAN_MICRO}>Burs</h3>
                      <IlanBody source={school.scholarshipNote} className="mt-2" />
                    </div>
                  )}
                </div>
              </Section>
            )}

            {school.tuitionNote && (
              <Section id="ucret" title="Öğrenim ücreti">
                <IlanBody source={school.tuitionNote} />
              </Section>
            )}

            {hasFacilities && (
              <Section id="olanaklar" title="Olanaklar">
                {(facts.length > 0 || school.languages.length > 0) && (
                  <dl className="mb-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                    {facts.length > 0 && (
                      <div>
                        <dt className={ILAN_MICRO}>Hizmetler</dt>
                        <dd className="mt-1 text-[var(--ilan-ink)]">{facts.join(" · ")}</dd>
                      </div>
                    )}
                    {school.languages.length > 0 && (
                      <div>
                        <dt className={ILAN_MICRO}>Yabancı diller</dt>
                        <dd className="mt-1 text-[var(--ilan-ink)]">{school.languages.join(", ")}</dd>
                      </div>
                    )}
                  </dl>
                )}
                {school.facilitiesNote && <IlanBody source={school.facilitiesNote} />}
              </Section>
            )}

            {school.coordinates && directions && (
              <Section id="konum" title="Konum">
                <SchoolMap coordinates={school.coordinates} name={school.name} />
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--ilan-ink-soft)]">
                  <span className="font-semibold text-[var(--ilan-ink)]">Yol tarifi:</span>
                  <a href={directions.google} target="_blank" rel="sponsored noopener noreferrer" className={ILAN_LINK}>Google Haritalar</a>
                  <a href={directions.apple} target="_blank" rel="sponsored noopener noreferrer" className={ILAN_LINK}>Apple Haritalar</a>
                  <a href={directions.yandex} target="_blank" rel="sponsored noopener noreferrer" className={ILAN_LINK}>Yandex Haritalar</a>
                </p>
              </Section>
            )}
          </div>

          <aside aria-label="İletişim bilgileri" className="lg:sticky lg:top-24 lg:self-start">
            <div className={`${ILAN_PANEL} p-5`}>
              <h2 className={ILAN_MICRO}>İletişim</h2>
              <dl className="mt-4 space-y-3 text-[15px]">
                {school.address && (
                  <div>
                    <dt className="sr-only">Adres</dt>
                    <dd className="flex gap-2 text-[var(--ilan-ink-soft)]">
                      <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ilan-brass)]" />
                      <span>
                        {school.address}
                        <span className="block text-[var(--ilan-muted)]">{school.district} / Mersin</span>
                      </span>
                    </dd>
                  </div>
                )}
                {links.phone && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ilan-muted)]">Telefon</dt>
                    <dd className="tabular text-right text-[var(--ilan-ink)]">{links.phone.label}</dd>
                  </div>
                )}
                {school.email && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ilan-muted)]">E-posta</dt>
                    <dd className="min-w-0 truncate text-right text-[var(--ilan-ink)]">{school.email}</dd>
                  </div>
                )}
                {links.instagram && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ilan-muted)]">Instagram</dt>
                    <dd className="text-right text-[var(--ilan-ink)]">@{links.instagram.handle}</dd>
                  </div>
                )}
              </dl>
            </div>
            <p className="mt-4 text-[13px] leading-relaxed text-[var(--ilan-muted)]">
              Hedefim Lise bu okulun tanıtımı için ücret alır. Devlet okulu bilgileri, sıralamalar ve puanlar bu tanıtımdan etkilenmez.
            </p>
          </aside>
        </div>

        <footer className="mt-16 flex flex-wrap items-center gap-3 border-t border-[var(--ilan-line)] pt-6 text-sm text-[var(--ilan-muted)]">
          <AdTag />
          <span>Bu sayfa ücretli tanıtımdır; bilgiler okulun beyanıdır.</span>
          <Link href="/okullar" className={ILAN_LINK}>Mersin&apos;deki tüm devlet liseleri</Link>
        </footer>
      </div>

      <StickyContactBar school={school.id} links={links} preview={preview} />
    </div>
  );
}
