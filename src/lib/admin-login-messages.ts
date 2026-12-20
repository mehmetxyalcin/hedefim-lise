// Admin giriş sayfasına ?error= ile taşınan mesajların tek kaynağı. Sayfa
// yalnız bu listedekileri gösterir: adres çubuğuna yazılan başka her metin
// genel bir mesaja dönüşür, böylece kimse giriş sayfasında kendi metnini
// (ör. sahte bir "şu numarayı arayın" uyarısı) gösteren bir bağlantı üretemez.

export const LOGIN_ERRORS = {
  required: "E-posta ve şifre zorunludur.",
  passwordShort: "Şifre en az 8 karakter olmalıdır.",
  invalidCredentials: "E-posta adresi veya şifre hatalı.",
  emailNotConfirmed: "E-posta adresiniz henüz doğrulanmamış.",
  rateLimited: "Çok fazla başarısız giriş denemesi. Lütfen birkaç dakika bekleyip tekrar deneyin.",
  network: "Bağlantı hatası. İnternet bağlantınızı kontrol edip tekrar deneyin.",
  failed: "Giriş yapılamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin.",
  notAdminSignIn: "Bu hesabın yönetici yetkisi bulunmuyor. Farklı bir hesapla giriş yapın.",
  notAdmin: "Bu hesabın yönetici yetkisi bulunmuyor.",
  roleUnverified: "Yönetici yetkiniz doğrulanamadı. Lütfen tekrar giriş yapın.",
  sessionExpired: "Oturumunuzun süresi dolmuş olabilir. Lütfen yeniden giriş yapın.",
  loginRequired: "Bu sayfaya erişmek için giriş yapmanız gerekiyor.",
  linkInvalid: "Giriş bağlantısı geçersiz veya süresi dolmuş. Lütfen yeniden giriş bağlantısı isteyin.",
  linkMissing: "Giriş bağlantısı eksik veya geçersiz. Lütfen yeniden deneyin.",
  sessionFailed: "Giriş oturumu oluşturulamadı. Bağlantının süresi dolmuş olabilir; lütfen yeniden deneyin.",
} as const;

const KNOWN = new Set<string>(Object.values(LOGIN_ERRORS));

/** Adresten gelen hata metni bilinen bir mesajsa onu, değilse genel mesajı döner. */
export function safeLoginError(value: string | undefined): string | null {
  if (!value) return null;
  return KNOWN.has(value) ? value : LOGIN_ERRORS.failed;
}
