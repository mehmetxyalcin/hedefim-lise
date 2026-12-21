// Yalnız route handler'dan kullanılır (next/headers istemcide çalışmaz).
import { createStaticClient } from "@/lib/supabase/static";
import { formRpcSecret, visitorClientHash } from "@/lib/visitor-forms";
import { isEventKind } from "@/lib/private-schools";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Arama motorları, bağlantı önizleyicileri ve otomasyon sayılmaz.
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram|curl|wget|python|axios|node-fetch/i;

export type EventResult = "counted" | "skipped";

/**
 * Olayı doğrular ve record_private_school_event ile sayar. Başka siteden
 * gelen istek (Origin farklı), bot, geçersiz gövde, sır ya da IP yoksa
 * veritabanına hiç gidilmez.
 */
export async function recordPrivateSchoolEvent(request: Request): Promise<EventResult> {
  const userAgent = request.headers.get("user-agent") ?? "";
  if (!userAgent || BOT.test(userAgent)) return "skipped";

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) return "skipped";
    } catch {
      return "skipped";
    }
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 500) return "skipped";
    body = JSON.parse(raw);
  } catch {
    return "skipped";
  }
  if (!body || typeof body !== "object") return "skipped";
  const { school, kind } = body as { school?: unknown; kind?: unknown };
  if (typeof school !== "string" || !UUID.test(school) || !isEventKind(kind)) return "skipped";

  const secret = formRpcSecret();
  if (!secret) return "skipped";
  const clientHash = await visitorClientHash("ozel-okul");
  if (!clientHash) return "skipped";

  try {
    const { error } = await createStaticClient().rpc("record_private_school_event", {
      p_secret: secret,
      p_school_id: school,
      p_kind: kind,
      p_client_hash: clientHash,
    });
    // Yayında olmayan okul ya da geçersiz tür beklenen bir red; günlüğe yalnız beklenmeyen hata yazılır.
    if (error && !/ps:invalid/.test(error.message)) console.error("Özel okul olayı sayılamadı:", error.message);
    return error ? "skipped" : "counted";
  } catch (error) {
    console.error("Özel okul olayı sayılamadı:", error instanceof Error ? error.message : error);
    return "skipped";
  }
}
