// Yalnız Server Action'lardan kullanılır (next/headers istemcide çalışmaz).
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/**
 * Ziyaretçi formlarının (iletişim, soru-cevap) veritabanı fonksiyonlarına
 * verdiği sunucu sırrı. Veritabanındaki private.app_secrets('form_rpc') ile
 * aynı olmalı; yoksa form gönderimi reddedilir. Bu sayede fonksiyonlar
 * publishable anahtarla doğrudan çağrılıp sitenin denetimleri atlanamaz.
 */
export function formRpcSecret(): string | null {
  const secret = process.env.FORM_RPC_SECRET?.trim();
  return secret && secret.length >= 32 ? secret : null;
}

/**
 * İstemci özeti: IP adresi saklanmaz; günlük değişen tuzla özetlenir. Yalnız
 * hız sınırı için kullanılır ve ertesi gün başka bir değere dönüşür.
 */
export async function visitorClientHash(scope: string): Promise<string | null> {
  const list = await headers();
  const ip =
    list.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    list.get("x-real-ip")?.trim() ||
    "";
  if (!ip) return null;
  const salt = process.env.QA_HASH_SALT ?? "hedefim-lise-soru-cevap";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${salt}:${scope}:${day}:${ip}`).digest("hex");
}

/** Bal küpü dolu ya da form birkaç saniyeden kısa sürede gönderildiyse bottur. */
export function looksLikeBot(honeypot: unknown, startedAt: unknown, minMs = 3000): boolean {
  const elapsed = Date.now() - Number(startedAt);
  return Boolean(honeypot) || !Number.isFinite(elapsed) || elapsed < minMs;
}
