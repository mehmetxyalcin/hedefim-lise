"use server";

import { createStaticClient } from "@/lib/supabase/static";
import { formRpcSecret, looksLikeBot, visitorClientHash } from "@/lib/visitor-forms";

export type ContactFormPayload = {
  name: string;
  email: string;
  phone: string;
  subject: string;
  schoolId: number | null;
  schoolNameText: string;
  message: string;
  /** Bal küpü: gerçek ziyaretçi bu alanı görmez, doldurmaz. */
  website: string;
  /** Formun açıldığı an (ms). */
  startedAt: number;
};

export type ContactResult = { success: true } | { success: false; error: string };

const GENERIC_ERROR = "Mesajınız gönderilemedi. Lütfen tekrar deneyin.";
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export async function sendContactMessage(payload: ContactFormPayload): Promise<ContactResult> {
  if (looksLikeBot(payload.website, payload.startedAt)) {
    return { success: false, error: GENERIC_ERROR };
  }

  const name = text(payload.name);
  const email = text(payload.email);
  const phone = text(payload.phone);
  const subject = text(payload.subject);
  const schoolNameText = text(payload.schoolNameText);
  const message = text(payload.message);

  if (!name) return { success: false, error: "Ad Soyad zorunludur." };
  if (name.length > 100) return { success: false, error: "Ad Soyad en fazla 100 karakter olabilir." };
  if (!email) return { success: false, error: "E-posta adresi zorunludur." };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { success: false, error: "Geçerli bir e-posta adresi girin." };
  if (phone.length > 30) return { success: false, error: "Telefon numarası çok uzun." };
  if (!subject || subject.length > 100) return { success: false, error: "Konu seçimi zorunludur." };
  if (schoolNameText.length > 200) return { success: false, error: "Okul adı en fazla 200 karakter olabilir." };
  if (!message) return { success: false, error: "Mesaj alanı zorunludur." };
  if (message.length < 20) return { success: false, error: "Mesajınız en az 20 karakter olmalıdır." };
  if (message.length > 5000) return { success: false, error: "Mesajınız en fazla 5000 karakter olabilir." };

  const schoolId = payload.schoolId;
  if (schoolId != null && (!Number.isSafeInteger(schoolId) || schoolId <= 0))
    return { success: false, error: "Seçilen okul bulunamadı. Lütfen okulu yeniden seçin." };

  const secret = formRpcSecret();
  if (!secret) {
    console.error("İletişim formu: FORM_RPC_SECRET tanımlı değil.");
    return { success: false, error: GENERIC_ERROR };
  }

  const supabase = createStaticClient();
  const { error } = await supabase.rpc("submit_contact_message", {
    p_secret: secret,
    p_name: name,
    p_email: email,
    p_subject: subject,
    p_message: message,
    p_phone: phone || null,
    p_school_id: schoolId,
    p_school_name_text: schoolNameText || null,
    p_client_hash: await visitorClientHash("iletisim"),
  });

  if (error) {
    if (error.message.includes("contact:school"))
      return { success: false, error: "Seçilen okul bulunamadı. Lütfen okulu yeniden seçin." };
    if (error.message.includes("contact:rate_limited"))
      return { success: false, error: "Kısa sürede çok mesaj gönderdiniz. Bir saat sonra yeniden deneyebilirsiniz." };
    if (error.message.includes("contact:busy"))
      return { success: false, error: "Şu anda çok mesaj geliyor. Lütfen biraz sonra yeniden deneyin." };
    console.error("İletişim mesajı kaydedilemedi:", error.message);
    return { success: false, error: GENERIC_ERROR };
  }

  return { success: true };
}
