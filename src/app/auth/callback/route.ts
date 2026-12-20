import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_ERRORS } from "@/lib/admin-login-messages";
import { getSiteUrl } from "@/lib/site";

function getSafeNextPath(next: string | null) {
  if (
    !next ||
    !next.startsWith("/admin") ||
    next.startsWith("//") ||
    next.startsWith("/admin/login")
  ) {
    return "/admin";
  }

  return next;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const authError = requestUrl.searchParams.get("error");
  const authErrorDescription = requestUrl.searchParams.get("error_description");
  const next = getSafeNextPath(requestUrl.searchParams.get("next"));
  // request.url'in kökü Hostinger'da CDN arkasındaki iç adres
  // (https://0.0.0.0:3000) olur; yönlendirmeler sitenin yayın adresine gider.
  const origin = getSiteUrl();

  if (authError) {
    // Adres çubuğundan gelen error_description ekrana taşınmaz: herkes
    // kendi metnini içeren bir bağlantı üretip giriş sayfasında
    // gösterebilirdi. Ayrıntı yalnız sunucu günlüğüne yazılır.
    console.error("Auth callback hatası:", authError, authErrorDescription?.slice(0, 300));
    return NextResponse.redirect(
      new URL(`/admin/login?error=${encodeURIComponent(LOGIN_ERRORS.linkInvalid)}`, origin),
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL(
        `/admin/login?error=${encodeURIComponent(LOGIN_ERRORS.linkMissing)}`,
        origin,
      ),
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(
        `/admin/login?error=${encodeURIComponent(LOGIN_ERRORS.sessionFailed)}`,
        origin,
      ),
    );
  }

  return NextResponse.redirect(new URL(next, origin));
}
