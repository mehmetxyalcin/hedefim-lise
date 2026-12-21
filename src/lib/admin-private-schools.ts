import { DISTRICTS } from "@/data/districts";
import { parseCoordinateInput } from "@/lib/coordinates";
import { slugifyTr, SLUG_PATTERN } from "@/lib/blog";
import {
  EVENT_KINDS,
  instagramHandle,
  isValidDate,
  normalizeEmail,
  normalizePhone,
  parseList,
  safeWebsite,
  SUMMARY_MAX,
  youtubeId,
  type EventKind,
} from "@/lib/private-schools";

// Yönetim formunun okunması ve doğrulanması: saf, test edilir. Server Action
// (app/admin/ozel-okullar/actions.ts) yalnız bunu çağırıp sonucu yazar.

export type PrivateSchoolRecord = {
  slug: string;
  name: string;
  district: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  summary: string;
  description: string;
  programs: string[];
  video_url: string | null;
  admission_note: string | null;
  scholarship_note: string | null;
  tuition_note: string | null;
  facilities_note: string | null;
  languages: string[];
  has_transport: boolean | null;
  has_meals: boolean | null;
  has_boarding: boolean | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  email: string | null;
  instagram: string | null;
  is_published: boolean;
  ad_starts_on: string;
  ad_ends_on: string;
  show_in_strips: boolean;
};

export type PrivateSchoolForm = {
  id: string | null;
  record: PrivateSchoolRecord;
  internalNote: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optional(form: FormData, key: string, max: number, label: string): string | null | { error: string } {
  const value = field(form, key).replace(/\r\n?/g, "\n");
  if (!value) return null;
  if (value.length > max) return { error: `${label} en fazla ${max} karakter olabilir.` };
  return value;
}

function triState(form: FormData, key: string): boolean | null {
  const value = field(form, key);
  if (value === "var") return true;
  if (value === "yok") return false;
  return null;
}

const isError = (value: unknown): value is { error: string } =>
  Boolean(value && typeof value === "object" && "error" in value);

/** Formu okur; ilk hatayı Türkçe mesajla döner. Hiçbir şey yazmaz. */
export function readPrivateSchoolForm(form: FormData): PrivateSchoolForm | { error: string } {
  const rawId = field(form, "id");
  if (rawId && !UUID.test(rawId)) return { error: "Kayıt geçersiz; sayfayı yenileyip tekrar deneyin." };

  const name = field(form, "name");
  if (name.length < 2 || name.length > 160) return { error: "Okul adı 2–160 karakter olmalıdır." };

  const slug = slugifyTr(field(form, "slug") || name).slice(0, 80).replace(/-+$/, "");
  if (!slug || !SLUG_PATTERN.test(slug)) return { error: "Adres (slug) en az bir harf veya rakam içermelidir." };

  const district = field(form, "district");
  if (!(DISTRICTS as readonly string[]).includes(district)) return { error: "İlçe için listeden geçerli bir seçenek seçin." };

  const location = parseCoordinateInput(field(form, "location"));
  if ("error" in location) return { error: location.error };

  const summary = field(form, "summary").replace(/\s+/g, " ");
  if (summary.length > SUMMARY_MAX) return { error: `Kısa tanıtım en fazla ${SUMMARY_MAX} karakter olabilir.` };
  const description = field(form, "description").replace(/\r\n?/g, "\n");
  if (description.length > 10000) return { error: "Okul hakkında metni en fazla 10.000 karakter olabilir." };

  const notes = {
    address: optional(form, "address", 300, "Adres"),
    admission_note: optional(form, "admission_note", 2000, "Kayıt bilgisi"),
    scholarship_note: optional(form, "scholarship_note", 2000, "Burs bilgisi"),
    tuition_note: optional(form, "tuition_note", 2000, "Ücret bilgisi"),
    facilities_note: optional(form, "facilities_note", 2000, "Olanaklar"),
  };
  for (const value of Object.values(notes)) if (isError(value)) return value;

  const contacts: Record<string, string | null> = {};
  const checks: [string, (raw: string) => string | null, string][] = [
    ["phone", normalizePhone, "Telefon Türkiye'de geçerli bir numara olmalıdır (ör. 0324 123 45 67)."],
    ["whatsapp", normalizePhone, "WhatsApp numarası Türkiye'de geçerli bir numara olmalıdır (ör. 0555 123 45 67)."],
    ["website", safeWebsite, "Web sitesi geçerli bir http:// veya https:// adresi olmalıdır."],
    ["email", normalizeEmail, "E-posta geçerli bir adres olmalıdır."],
    ["instagram", instagramHandle, "Instagram kullanıcı adı ya da profil adresi geçersiz."],
  ];
  for (const [key, normalize, message] of checks) {
    const raw = field(form, key);
    const value = raw ? normalize(raw) : null;
    if (raw && !value) return { error: message };
    contacts[key] = value;
  }

  const rawVideo = field(form, "video_url");
  const videoId = rawVideo ? youtubeId(rawVideo) : null;
  if (rawVideo && !videoId) return { error: "Tanıtım videosu bir YouTube adresi olmalıdır." };

  const status = field(form, "status");
  if (status !== "taslak" && status !== "yayinda") return { error: "Yayın durumu için listeden geçerli bir seçenek seçin." };

  const starts = field(form, "ad_starts_on");
  const ends = field(form, "ad_ends_on");
  if (!isValidDate(starts)) return { error: "Reklam başlangıç tarihi geçerli bir gün olmalıdır." };
  if (!isValidDate(ends)) return { error: "Reklam bitiş tarihi geçerli bir gün olmalıdır." };
  if (ends < starts) return { error: "Reklam bitiş tarihi başlangıçtan önce olamaz." };

  const internalNote = field(form, "internal_note").replace(/\r\n?/g, "\n");
  if (internalNote.length > 5000) return { error: "İç not en fazla 5.000 karakter olabilir." };

  return {
    id: rawId || null,
    internalNote,
    record: {
      slug,
      name,
      district,
      address: notes.address as string | null,
      latitude: location.coordinates?.latitude ?? null,
      longitude: location.coordinates?.longitude ?? null,
      summary,
      description,
      programs: parseList(field(form, "programs"), 10),
      video_url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
      admission_note: notes.admission_note as string | null,
      scholarship_note: notes.scholarship_note as string | null,
      tuition_note: notes.tuition_note as string | null,
      facilities_note: notes.facilities_note as string | null,
      languages: parseList(field(form, "languages"), 10),
      has_transport: triState(form, "has_transport"),
      has_meals: triState(form, "has_meals"),
      has_boarding: triState(form, "has_boarding"),
      phone: contacts.phone,
      whatsapp: contacts.whatsapp,
      website: contacts.website,
      email: contacts.email,
      instagram: contacts.instagram,
      is_published: status === "yayinda",
      ad_starts_on: starts,
      ad_ends_on: ends,
      show_in_strips: form.get("show_in_strips") === "on",
    },
  };
}

/** Formdaki fotoğraf sırası ve kaldırılacaklar (yalnız geçerli kimlikler). */
export function readPhotoChanges(form: FormData): { order: string[]; remove: Set<string>; alts: Map<string, string> } {
  const ids = (key: string) =>
    form.getAll(key).filter((value): value is string => typeof value === "string" && UUID.test(value));
  const alts = new Map<string, string>();
  for (const id of ids("photo_order")) {
    const alt = field(form, `photo_alt_${id}`).slice(0, 200);
    alts.set(id, alt);
  }
  return { order: [...new Set(ids("photo_order"))], remove: new Set(ids("remove_photo")), alts };
}

export type StatRow = { private_school_id?: string; day: string; kind: string; count: number };

/** Olay türü başına toplam; bilinmeyen tür atlanır. */
export function totalsByKind(rows: StatRow[]): Record<EventKind, number> {
  const totals = Object.fromEntries(EVENT_KINDS.map((kind) => [kind, 0])) as Record<EventKind, number>;
  for (const row of rows) if (row.kind in totals) totals[row.kind as EventKind] += row.count;
  return totals;
}

export const CLICK_KINDS: EventKind[] = [
  "click_phone",
  "click_whatsapp",
  "click_website",
  "click_directions",
  "click_email",
  "click_instagram",
];

export function clickTotal(totals: Record<EventKind, number>): number {
  return CLICK_KINDS.reduce((sum, kind) => sum + totals[kind], 0);
}

/** Gün × tür tablosu: aralıktaki her gün bir satır (boş günler sıfır). */
export function dailyTable(rows: StatRow[], from: string, to: string): { day: string; counts: Record<EventKind, number> }[] {
  const byDay = new Map<string, StatRow[]>();
  for (const row of rows) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row]);
  const out: { day: string; counts: Record<EventKind, number> }[] = [];
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = start; t <= end && out.length < 400; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push({ day, counts: totalsByKind(byDay.get(day) ?? []) });
  }
  return out;
}

/** CSV (Excel Türkçe için noktalı virgül ve BOM). */
export function statsCsv(schoolName: string, rows: { day: string; counts: Record<EventKind, number> }[], labels: Record<EventKind, string>): string {
  const escape = (value: string) => (/[;"\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const header = ["Gün", ...EVENT_KINDS.map((kind) => labels[kind])];
  const lines = [
    escape(`${schoolName} · Hedefim Lise tanıtım raporu (yaklaşık, tekil günlük ziyaretçi)`),
    header.map(escape).join(";"),
    ...rows.map((row) => [row.day, ...EVENT_KINDS.map((kind) => String(row.counts[kind]))].join(";")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
