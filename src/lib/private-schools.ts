// Özel okul (ücretli tanıtım) kuralları: tek yer. Veritabanındaki
// private_school_is_live ile aynı anlam; istemci ve sunucu bunu kullanır.

export const STRIP_LIMIT = 4;
export const MAX_PHOTOS = 10;
export const SUMMARY_MAX = 220;
export const PRIVATE_SCHOOLS_PATH = "/ozel-okullar";

export const EVENT_KINDS = [
  "strip_impression",
  "list_impression",
  "page_view",
  "click_phone",
  "click_whatsapp",
  "click_website",
  "click_directions",
  "click_email",
  "click_instagram",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export function isEventKind(value: unknown): value is EventKind {
  return typeof value === "string" && (EVENT_KINDS as readonly string[]).includes(value);
}

export const EVENT_LABELS: Record<EventKind, string> = {
  strip_impression: "Şeritte görüldü",
  list_impression: "Listede görüldü",
  page_view: "Sayfası açıldı",
  click_phone: "Ara",
  click_whatsapp: "WhatsApp",
  click_website: "Web sitesi",
  click_directions: "Yol tarifi",
  click_email: "E-posta",
  click_instagram: "Instagram",
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** İstanbul takvim günü (YYYY-MM-DD). Reklam günleri İstanbul saatine göre sayılır. */
export function istanbulToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isValidDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

type AdWindow = { isPublished: boolean; adStartsOn: string; adEndsOn: string };

/** Yayında mı: yayın açık ve bugün başlangıç ile bitiş günü arasında (ikisi dahil). */
export function isLive(school: AdWindow, today: string): boolean {
  return school.isPublished && school.adStartsOn <= today && today <= school.adEndsOn;
}

export type AdStatus = "live" | "scheduled" | "expired" | "draft";

export function adStatus(school: AdWindow, today: string): AdStatus {
  if (!school.isPublished) return "draft";
  if (today < school.adStartsOn) return "scheduled";
  if (today > school.adEndsOn) return "expired";
  return "live";
}

export const AD_STATUS_LABELS: Record<AdStatus, string> = {
  live: "Yayında",
  scheduled: "Zamanlanmış",
  expired: "Süresi doldu",
  draft: "Taslak",
};

/** Bitişe kalan gün (bitiş günü dahil sayılmaz: bugün biterse 0). */
export function daysLeft(school: { adEndsOn: string }, today: string): number {
  const ms = Date.parse(`${school.adEndsOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Türkiye telefonu → +90XXXXXXXXXX. Sabit hat, cep ve 0850; 10 haneli ulusal numara. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  if (!/^[2-58]\d{9}$/.test(digits)) return null; // 2–4 sabit, 5 cep, 8 (0850)
  return `+90${digits}`;
}

export function formatPhone(e164: string): string {
  const d = e164.replace(/^\+90/, "");
  if (d.length !== 10) return e164;
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}`;
}

export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/^\+/, "")}`;
}

/** YouTube video kimliği (watch, youtu.be, shorts, embed). Başka kaynak kabul edilmez. */
export function youtubeId(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const match = /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname);
      id = match?.[1] ?? null;
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** Ziyaretçiye gidecek web adresi: yalnız http/https; şema yoksa https eklenir. */
export function safeWebsite(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    const href = url.toString();
    return href.length <= 300 ? href : null;
  } catch {
    return null;
  }
}

/** Instagram kullanıcı adı: "@okul", "okul" ya da profil adresi. */
export function instagramHandle(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  const fromUrl = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(value);
  if (fromUrl) value = fromUrl[1];
  value = value.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(value) ? value : null;
}

export function normalizeEmail(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) && value.length <= 254 ? value : null;
}

/** Karıştırılmış kopya (Fisher–Yates). Sıra ödemeye göre değil, her ziyarette değişir. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Yayında özel okul yokken menüden "Özel Okullar" bağlantısı çıkar. */
export function navItemsForLiveState<T extends { href: string }>(items: T[], hasLive: boolean): T[] {
  if (hasLive) return items;
  return items.filter((item) => item.href.split(/[?#]/)[0].replace(/\/+$/, "") !== PRIVATE_SCHOOLS_PATH);
}

/** Satır listesi (her satır bir madde) → dizi; boşlar atılır, tekrarlar birleşir. */
export function parseList(raw: string, max = 20): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split(/[\n,]/)) {
    const value = line.trim().slice(0, 80);
    const key = value.toLocaleLowerCase("tr-TR");
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= max) break;
  }
  return out;
}
