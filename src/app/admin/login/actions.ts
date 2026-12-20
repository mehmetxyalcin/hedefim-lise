"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_ERRORS } from "@/lib/admin-login-messages";

function getAuthErrorMessage(message: string): string {
  const lower = message.toLowerCase();

  // Hesabın var olup olmadığı ele verilmesin: bilinmeyen e-posta da hatalı
  // şifre ile aynı mesajı alır.
  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid credentials") ||
    lower.includes("wrong password") ||
    lower.includes("user not found") ||
    lower.includes("no user")
  ) {
    return LOGIN_ERRORS.invalidCredentials;
  }

  if (lower.includes("email not confirmed")) {
    return LOGIN_ERRORS.emailNotConfirmed;
  }

  if (
    lower.includes("too many requests") ||
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit")
  ) {
    return LOGIN_ERRORS.rateLimited;
  }

  if (lower.includes("network") || lower.includes("fetch")) {
    return LOGIN_ERRORS.network;
  }

  return LOGIN_ERRORS.failed;
}

function getSafeNext(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/admin") ||
    value.startsWith("//") ||
    value.startsWith("/admin/login")
  ) {
    return "/admin";
  }
  return value;
}

export async function signInAdmin(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = getSafeNext(String(formData.get("next") ?? ""));

  const loginRedirect = (msg: string) =>
    redirect(`/admin/login?error=${encodeURIComponent(msg)}&next=${encodeURIComponent(next)}`);

  if (!email || !password) {
    loginRedirect(LOGIN_ERRORS.required);
  }

  if (password.length < 8) {
    loginRedirect(LOGIN_ERRORS.passwordShort);
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    loginRedirect(
      error ? getAuthErrorMessage(error.message) : LOGIN_ERRORS.failed,
    );
  }

  // Admin rol kontrolü
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user!.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    await supabase.auth.signOut();
    loginRedirect(LOGIN_ERRORS.notAdminSignIn);
  }

  redirect(next);
}

export async function signOutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
