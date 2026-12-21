"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, CircleCheck, Eye } from "lucide-react";
import { UnsavedChangesWarning } from "@/components/admin/UnsavedChangesWarning";
import { LocationField } from "@/components/admin/tabs/LocationField";
import { AdminButton, adminButton } from "@/components/admin/ui/Button";
import { adminCard, adminFocus, adminHint, adminInput, adminLabel } from "@/components/admin/ui/styles";
import { DISTRICTS } from "@/data/districts";
import { slugifyTr } from "@/lib/blog";
import { cn } from "@/lib/cn";
import { formatPhone, istanbulToday, MAX_PHOTOS, SUMMARY_MAX } from "@/lib/private-schools";
import { shrinkImage } from "@/lib/shrink-image";
import type { PrivateSchoolFormState } from "@/app/admin/ozel-okullar/actions";
import type { PrivateSchool } from "@/types/privateSchool";

type Props = {
  school: PrivateSchool | null;
  internalNote: string;
  action: (state: PrivateSchoolFormState, formData: FormData) => Promise<PrivateSchoolFormState>;
};

const fileClass =
  "block w-full text-sm text-admin-body file:mr-3 file:rounded-lg file:border file:border-admin-line-strong file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-admin-body hover:file:bg-admin-line-soft";

function Counter({ value, max }: { value: string; max: number }) {
  const length = value.trim().length;
  return <span className={cn("text-xs tabular-nums", length > max ? "font-semibold text-rose-700" : "text-admin-muted")}>{length} / {max}</span>;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className={cn(adminCard, "space-y-5 p-5")}>
      <div>
        <h2 className="text-[15px] font-bold text-admin-ink">{title}</h2>
        {hint && <p className="mt-1 text-[13px] text-admin-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Text({ name, label, value, hint, max = 300, type = "text", placeholder }: { name: string; label: string; value?: string | null; hint?: string; max?: number; type?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className={adminLabel}>{label}</span>
      <input name={name} type={type} defaultValue={value ?? ""} maxLength={max} placeholder={placeholder} className={adminInput} />
      {hint && <span className={adminHint}>{hint}</span>}
    </label>
  );
}

function Area({ name, label, value, hint, rows = 4, max = 2000, placeholder }: { name: string; label: string; value?: string | null; hint?: string; rows?: number; max?: number; placeholder?: string }) {
  return (
    <label className="block">
      <span className={adminLabel}>{label}</span>
      <textarea name={name} rows={rows} defaultValue={value ?? ""} maxLength={max} placeholder={placeholder} className={cn(adminInput, "leading-relaxed")} />
      {hint && <span className={adminHint}>{hint}</span>}
    </label>
  );
}

function TriState({ name, label, value }: { name: string; label: string; value: boolean | null }) {
  return (
    <label className="block">
      <span className={adminLabel}>{label}</span>
      <select name={name} defaultValue={value === true ? "var" : value === false ? "yok" : ""} className={adminInput}>
        <option value="">Belirtilmedi (gösterilmez)</option>
        <option value="var">Var</option>
        <option value="yok">Yok</option>
      </select>
    </label>
  );
}

/** Seçilen görselleri gönderilmeden önce küçültür (çoklu seçim). */
async function shrinkAll(input: HTMLInputElement) {
  const files = [...(input.files ?? [])];
  if (files.length === 0) return;
  input.setCustomValidity("Görseller hazırlanıyor, lütfen bir saniye bekleyin.");
  try {
    const smaller = await Promise.all(files.map((file) => shrinkImage(file).catch(() => file)));
    const transfer = new DataTransfer();
    for (const file of smaller) transfer.items.add(file);
    input.files = transfer.files;
  } finally {
    input.setCustomValidity("");
  }
}

export function PrivateSchoolForm({ school, internalNote, action }: Props) {
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(action, null);
  const today = istanbulToday();

  const [name, setName] = useState(school?.name ?? "");
  const [slug, setSlug] = useState(school?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(school));
  const [summary, setSummary] = useState(school?.summary ?? "");
  const [status, setStatus] = useState<"taslak" | "yayinda">(school?.isPublished ? "yayinda" : "taslak");
  const [photoOrder, setPhotoOrder] = useState(() => (school?.photos ?? []).map((photo) => photo.id));
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [newCount, setNewCount] = useState(0);

  const effectiveSlug = slugTouched ? slug : slugifyTr(name);
  const photosById = new Map((school?.photos ?? []).map((photo) => [photo.id, photo]));
  const keptCount = photoOrder.filter((id) => !removed.has(id)).length;
  const overLimit = keptCount + newCount > MAX_PHOTOS;

  useEffect(() => {
    if (!state) return;
    window.dispatchEvent(new window.CustomEvent("admin-form-settled", { detail: { success: state.success } }));
    if (state.success) router.refresh();
  }, [state, router]);

  // Kayıttan sonra sunucudan gelen yeni fotoğraf listesine uyum (render
  // sırasında, önceki değerle karşılaştırarak; effect içinde state yazılmaz).
  const photoKey = (school?.photos ?? []).map((photo) => photo.id).join(",");
  const [seenPhotoKey, setSeenPhotoKey] = useState(photoKey);
  if (seenPhotoKey !== photoKey) {
    setSeenPhotoKey(photoKey);
    setPhotoOrder(photoKey ? photoKey.split(",") : []);
    setRemoved(new Set());
    setNewCount(0);
  }
  // Başarılı kayıttan sonra dosya alanları boşalır; aynı dosya ikinci kez yüklenmez.
  const fileKey = state?.success ? state.savedAt : 0;

  function move(index: number, delta: number) {
    setPhotoOrder((order) => {
      const next = [...order];
      const target = index + delta;
      if (target < 0 || target >= next.length) return order;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  return (
    <form
      data-admin-school-form="true"
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      <UnsavedChangesWarning />
      {school && <input type="hidden" name="id" value={school.id} />}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-6">
          <Section title="Okul">
            <label className="block">
              <span className={adminLabel}>Okul adı</span>
              <input
                name="name"
                required
                maxLength={160}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ör. Örnek Koleji Anadolu Lisesi"
                className={cn(adminInput, "text-base font-semibold")}
              />
            </label>
            <label className="block">
              <span className={adminLabel}>Adres (slug)</span>
              <span className="flex items-stretch overflow-hidden rounded-lg border border-admin-line-strong focus-within:border-admin-accent focus-within:ring-2 focus-within:ring-admin-accent/20">
                <span className="flex items-center border-r border-admin-line bg-admin-line-soft px-3 text-sm text-admin-muted">/ozel-okullar/</span>
                <input
                  name="slug"
                  value={effectiveSlug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(event.target.value);
                  }}
                  onBlur={() => setSlug(slugifyTr(effectiveSlug))}
                  maxLength={80}
                  className="min-h-10 w-full min-w-0 bg-white px-3 text-sm text-admin-ink outline-none"
                />
              </span>
              <span className={adminHint}>Okul adından otomatik oluşur.</span>
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className={adminLabel}>İlçe</span>
                <select name="district" required defaultValue={school?.district ?? ""} className={adminInput}>
                  <option value="" disabled>
                    İlçe seçin
                  </option>
                  {DISTRICTS.map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </select>
              </label>
              <Area
                name="programs"
                label="Programlar"
                rows={3}
                max={800}
                value={school?.programs.join("\n")}
                placeholder={"Anadolu Lisesi\nFen Lisesi"}
                hint="Her satıra bir program."
              />
            </div>
            <label className="block">
              <span className="flex items-baseline justify-between">
                <span className={adminLabel}>Kısa tanıtım</span>
                <Counter value={summary} max={SUMMARY_MAX} />
              </span>
              <textarea
                name="summary"
                rows={2}
                maxLength={SUMMARY_MAX}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                className={adminInput}
              />
              <span className={adminHint}>Liste ve şerit kartında görünür. Okulun kendi ifadesi; “en iyi” gibi karşılaştırmalı iddialar kullanmayın.</span>
            </label>
            <Area
              name="description"
              label="Okul hakkında"
              rows={10}
              max={10000}
              value={school?.description}
              hint="Okulun gönderdiği tanıtım metni. Paragrafları boş satırla ayırın; **kalın** ve - madde kullanılabilir."
            />
          </Section>

          <Section title="Kayıt, burs ve ücret" hint="Boş bırakılan bölüm sayfada hiç görünmez.">
            <Area name="admission_note" label="Kayıt bilgisi" value={school?.admissionNote} placeholder="Kayıt dönemi, kabul koşulları…" />
            <Area name="scholarship_note" label="Burs bilgisi" value={school?.scholarshipNote} placeholder="Burs sınavı tarihi, burs oranları…" />
            <Area
              name="tuition_note"
              label="Öğrenim ücreti"
              value={school?.tuitionNote}
              hint="Yalnız okul paylaşmak isterse. Okulun beyan ettiği biçimde yazın (KDV dahil/hariç, yıl)."
            />
          </Section>

          <Section title="Olanaklar">
            <Area name="languages" label="Yabancı diller" rows={2} max={600} value={school?.languages.join("\n")} placeholder={"İngilizce\nAlmanca"} hint="Her satıra bir dil." />
            <div className="grid gap-5 sm:grid-cols-3">
              <TriState name="has_transport" label="Servis" value={school?.hasTransport ?? null} />
              <TriState name="has_meals" label="Yemek" value={school?.hasMeals ?? null} />
              <TriState name="has_boarding" label="Pansiyon" value={school?.hasBoarding ?? null} />
            </div>
            <Area name="facilities_note" label="Diğer olanaklar" value={school?.facilitiesNote} placeholder="Kulüpler, spor salonu, laboratuvarlar…" />
          </Section>

          <Section title="İletişim ve konum" hint="Ziyaretçi okula bu bilgilerle ulaşır; tıklamalar raporda sayılır.">
            <div className="grid gap-5 sm:grid-cols-2">
              <Text name="phone" label="Telefon" type="tel" value={school?.phone ? formatPhone(school.phone) : ""} placeholder="0324 123 45 67" />
              <Text name="whatsapp" label="WhatsApp" type="tel" value={school?.whatsapp ? formatPhone(school.whatsapp) : ""} placeholder="0555 123 45 67" />
              <Text name="website" label="Web sitesi" value={school?.website} placeholder="https://okul.k12.tr" />
              <Text name="email" label="E-posta" type="email" max={254} value={school?.email} />
              <Text name="instagram" label="Instagram" value={school?.instagram ? `@${school.instagram}` : ""} placeholder="@okuladi" />
              <Text name="video_url" label="Tanıtım videosu (YouTube)" value={school?.videoUrl} placeholder="https://www.youtube.com/watch?v=…" />
            </div>
            <Area name="address" label="Adres" rows={2} max={300} value={school?.address} />
            <LocationField coordinates={school?.coordinates} />
          </Section>

          <Section title="Görseller" hint={`Kapak, logo ve en fazla ${MAX_PHOTOS} fotoğraf. Büyük görseller gönderilmeden önce otomatik küçültülür.`}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <span className={adminLabel}>Kapak görseli</span>
                {school?.coverImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={school.coverImageUrl} alt="" className="aspect-[16/10] w-full rounded-lg border border-admin-line object-cover" />
                )}
                <input key={`cover-${fileKey}`} type="file" name="cover_file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void shrinkAll(event.target)} className={fileClass} />
                {school?.coverImageUrl && (
                  <label className="inline-flex items-center gap-2 text-sm text-admin-body">
                    <input type="checkbox" name="remove_cover" className="h-4 w-4" /> Kapağı kaldır
                  </label>
                )}
                <span className={adminHint}>Yatay görsel. Yoksa ilk fotoğraf kullanılır.</span>
              </div>
              <div className="space-y-2">
                <span className={adminLabel}>Logo</span>
                {school?.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={school.logoUrl} alt="" className="h-20 w-20 rounded-lg border border-admin-line bg-white object-contain p-1" />
                )}
                <input key={`logo-${fileKey}`} type="file" name="logo_file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void shrinkAll(event.target)} className={fileClass} />
                {school?.logoUrl && (
                  <label className="inline-flex items-center gap-2 text-sm text-admin-body">
                    <input type="checkbox" name="remove_logo" className="h-4 w-4" /> Logoyu kaldır
                  </label>
                )}
              </div>
            </div>

            {photoOrder.length > 0 && (
              <ol className="divide-y divide-admin-line-soft rounded-lg border border-admin-line">
                {photoOrder.map((id, index) => {
                  const photo = photosById.get(id);
                  if (!photo) return null;
                  const isRemoved = removed.has(id);
                  return (
                    <li key={id} className={cn("flex items-center gap-3 p-3", isRemoved && "opacity-50")}>
                      <input type="hidden" name="photo_order" value={id} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.imageUrl} alt="" className="h-14 w-20 shrink-0 rounded-md object-cover" />
                      <input
                        name={`photo_alt_${id}`}
                        defaultValue={photo.altText ?? ""}
                        maxLength={200}
                        placeholder="Görselde ne var? (ekran okuyucular için)"
                        aria-label={`${index + 1}. fotoğrafın açıklaması`}
                        className={cn(adminInput, "min-w-0")}
                      />
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Yukarı taşı" className={cn("rounded-md p-1.5 text-admin-body hover:bg-admin-line-soft disabled:opacity-30", adminFocus)}>
                          <ArrowUp aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => move(index, 1)} disabled={index === photoOrder.length - 1} aria-label="Aşağı taşı" className={cn("rounded-md p-1.5 text-admin-body hover:bg-admin-line-soft disabled:opacity-30", adminFocus)}>
                          <ArrowDown aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-admin-body">
                          <input
                            type="checkbox"
                            name="remove_photo"
                            value={id}
                            checked={isRemoved}
                            onChange={(event) =>
                              setRemoved((current) => {
                                const next = new Set(current);
                                if (event.target.checked) next.add(id);
                                else next.delete(id);
                                return next;
                              })
                            }
                            className="h-4 w-4"
                          />
                          Kaldır
                        </label>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <label className="block">
              <span className={adminLabel}>Fotoğraf ekle</span>
              <input
                key={`photos-${fileKey}`}
                type="file"
                name="photo_files"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(event) => {
                  setNewCount(event.target.files?.length ?? 0);
                  void shrinkAll(event.target);
                }}
                className={fileClass}
              />
              <span className={cn(adminHint, overLimit && "font-semibold text-rose-700")}>
                {overLimit
                  ? `En fazla ${MAX_PHOTOS} fotoğraf olabilir; şu an ${keptCount} kayıtlı, ${newCount} yeni seçili.`
                  : `${keptCount} / ${MAX_PHOTOS} fotoğraf. Yeni fotoğraflar sona eklenir.`}
              </span>
            </label>
          </Section>
        </div>

        <div className="space-y-6 xl:sticky xl:top-20">
          <Section title="Reklam">
            <fieldset>
              <legend className="sr-only">Yayın durumu</legend>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-admin-line-soft p-1">
                {(["taslak", "yayinda"] as const).map((value) => (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-admin-accent",
                      status === value ? "bg-white text-admin-ink shadow-sm" : "text-admin-muted hover:text-admin-ink",
                    )}
                  >
                    <input type="radio" name="status" value={value} checked={status === value} onChange={() => setStatus(value)} className="sr-only" />
                    {value === "taslak" ? "Taslak" : "Yayında"}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className={adminLabel}>Başlangıç</span>
                <input type="date" name="ad_starts_on" required defaultValue={school?.adStartsOn ?? today} className={adminInput} />
              </label>
              <label className="block">
                <span className={adminLabel}>Bitiş</span>
                <input type="date" name="ad_ends_on" required defaultValue={school?.adEndsOn ?? ""} className={adminInput} />
              </label>
            </div>
            <p className={adminHint}>
              Türkiye saatiyle; bitiş günü dahil. Okul yalnız “Yayında” seçiliyken ve bu tarihler arasında sitede görünür. Süre bitince kendiliğinden kalkar.
            </p>
            <label className="flex items-start gap-2 text-sm text-admin-body">
              <input type="checkbox" name="show_in_strips" defaultChecked={school?.showInStrips ?? true} className="mt-0.5 h-4 w-4" />
              <span>
                Şeritlerde göster
                <span className="block text-xs text-admin-muted">Ana sayfa ve okul listesinin altındaki “Tanıtım · Özel okullar” şeridi.</span>
              </span>
            </label>
          </Section>
          <Section title="İç not" hint="Yalnız yönetimde görünür; ziyaretçiye asla gönderilmez.">
            <textarea
              name="internal_note"
              rows={5}
              maxLength={5000}
              defaultValue={internalNote}
              placeholder="Sözleşme, tutar, fatura, okuldaki yetkili…"
              aria-label="İç not"
              className={adminInput}
            />
          </Section>
        </div>
      </div>

      {state?.success === false && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {state.message}
        </div>
      )}

      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-xl border border-admin-line bg-white px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
        <p className={cn("text-sm text-admin-muted", !state?.success && "hidden sm:block")} aria-live="polite">
          {state?.success ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <CircleCheck aria-hidden="true" className="h-4 w-4" />
              {state.message}
            </span>
          ) : status === "yayinda" ? (
            "Kaydettiğinizde okul reklam tarihleri içinde sitede görünür."
          ) : (
            "Taslaklar yalnız yönetimde ve önizlemede görünür."
          )}
        </p>
        <div className="flex shrink-0 justify-end gap-2">
          {school && (
            <Link href={`/admin/ozel-okullar/${school.id}/onizleme`} target="_blank" className={adminButton({ variant: "ghost" })}>
              <Eye aria-hidden="true" className="h-4 w-4" />
              Önizle
            </Link>
          )}
          <span className="hidden sm:block">
            <Link href="/admin/ozel-okullar" className={adminButton()}>
              {school ? "Listeye dön" : "İptal"}
            </Link>
          </span>
          <AdminButton type="submit" variant="primary" loading={pending} disabled={overLimit}>
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </AdminButton>
        </div>
      </div>
    </form>
  );
}
