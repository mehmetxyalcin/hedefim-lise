"use server";

import { createStaticClient } from "@/lib/supabase/static";
import { checkSubmission, TOKEN_PATTERN, type SubmissionInput } from "@/lib/qa";
import { formRpcSecret, looksLikeBot, visitorClientHash } from "@/lib/visitor-forms";
import { mapQuestionStatus, type QuestionStatus, type QuestionStatusRow } from "@/types/faq";

export type SubmitQuestionPayload = SubmissionInput & {
  /** Bal küpü: gerçek ziyaretçi bu alanı görmez, doldurmaz. */
  website: string;
  /** Formun açıldığı an (ms). Birkaç saniyeden kısa sürede gelen gönderim bottur. */
  startedAt: number;
};

export type SubmitQuestionResult =
  | { ok: true; token: string }
  | { ok: false; error: string; field?: keyof SubmissionInput };

const GENERIC_ERROR = "Sorun gönderilemedi. Biraz sonra yeniden dene.";

export async function submitQuestion(payload: SubmitQuestionPayload): Promise<SubmitQuestionResult> {
  if (looksLikeBot(payload.website, payload.startedAt)) {
    // Bota başarı görünümü verme, ama kaydetme de.
    return { ok: false, error: GENERIC_ERROR };
  }

  const check = checkSubmission({
    question: String(payload.question ?? ""),
    categoryId: String(payload.categoryId ?? ""),
    nickname: String(payload.nickname ?? ""),
  });
  if (!check.ok) return { ok: false, error: check.error, field: check.field };

  const secret = formRpcSecret();
  if (!secret) {
    console.error("Soru formu: FORM_RPC_SECRET tanımlı değil.");
    return { ok: false, error: GENERIC_ERROR };
  }

  const supabase = createStaticClient();
  const { data, error } = await supabase.rpc("submit_visitor_question", {
    p_secret: secret,
    p_question: check.value.question,
    p_category_id: check.value.categoryId,
    p_nickname: check.value.nickname,
    p_client_hash: await visitorClientHash("soru-cevap"),
  });

  if (error) {
    if (error.message.includes("qa:rate_limited"))
      return { ok: false, error: "Kısa sürede çok soru gönderdin. Bir saat sonra yeniden deneyebilirsin." };
    if (error.message.includes("qa:busy"))
      return { ok: false, error: "Şu anda çok soru geliyor. Biraz sonra yeniden dene." };
    if (error.message.includes("qa:question_length"))
      return { ok: false, field: "question", error: "Sorun 10 ile 300 karakter arasında olmalı." };
    console.error("Soru gönderilemedi:", error.message);
    return { ok: false, error: GENERIC_ERROR };
  }

  const token = String(data ?? "");
  if (!TOKEN_PATTERN.test(token)) return { ok: false, error: GENERIC_ERROR };
  return { ok: true, token };
}

/** Takip anahtarıyla soru durumu. Anahtar geçersizse ya da kayıt yoksa null. */
export async function getQuestionStatus(token: string): Promise<QuestionStatus | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const supabase = createStaticClient();
  const { data, error } = await supabase.rpc("get_question_status", { p_token: token });
  if (error) {
    console.error("Soru durumu okunamadı:", error.message);
    return null;
  }
  const row = (data as QuestionStatusRow[] | null)?.[0];
  return row ? mapQuestionStatus(row) : null;
}

/** "Sorduklarım" listesi: tarayıcıda saklı anahtarların durumları (en çok 20). */
export async function getQuestionStatuses(
  tokens: string[],
): Promise<{ token: string; status: QuestionStatus | null }[]> {
  const unique = [...new Set(Array.isArray(tokens) ? tokens : [])]
    .filter((token) => typeof token === "string" && TOKEN_PATTERN.test(token))
    .slice(0, 20);
  return Promise.all(unique.map(async (token) => ({ token, status: await getQuestionStatus(token) })));
}
