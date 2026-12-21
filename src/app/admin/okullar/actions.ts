"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validateAdminForm, schoolFormRules } from "@/lib/admin-form-validation";
import { parseCoordinateInput } from "@/lib/coordinates";
import { requireAdmin } from "@/lib/admin-auth";
import { safeAdminReturn, withFlash } from "@/lib/admin-return";
import { parseImportNumber } from "@/lib/import-validation";
import { parseScoreScope, programsForSave } from "@/lib/school-programs";

export type ActionResult = { success: boolean; message: string };

const maxImageSize = 5 * 1024 * 1024;

function toArray(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toNumberArray(values: FormDataEntryValue[]) {
  return [...new Set(
    values
      .map((value) => Number(value))
      .filter((value) => Number.isInteger(value) && value > 0),
  )];
}

// Konum alanı formda yoksa hiçbir şey yazılmaz; boşsa konum silinir.
// Doğrulama önceden geçtiği için burada hata dalı yalnız savunmadır.
function locationColumns(formData: FormData): { latitude?: number | null; longitude?: number | null } {
  const raw = formData.get("location");
  if (typeof raw !== "string") return {};
  const parsed = parseCoordinateInput(raw);
  if ("error" in parsed) return {};
  return {
    latitude: parsed.coordinates?.latitude ?? null,
    longitude: parsed.coordinates?.longitude ?? null,
  };
}

function toNullableString(value: FormDataEntryValue | null) {
  const parsed = String(value ?? "").trim();
  return parsed === "" ? null : parsed;
}

function toBoolean(value: FormDataEntryValue | null) {
  return value === "on";
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9.-]/g, "-").toLowerCase();
}

function normalizeSlug(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

// Okul formu hataları: sekmeli form mesajı gösterir ve taslak korunur.
class SchoolFormError extends Error {}

function getNormalizedSlug(formData: FormData) {
  const slug = normalizeSlug(getRequiredString(formData, "slug", "Slug"));

  if (!slug) {
    throw new SchoolFormError("Slug küçük harf, rakam veya tire içermelidir.");
  }

  return slug;
}


function getActionErrorMessage(error: { code?: string; message: string }) {
  if (error.code === "23505" || error.message.toLowerCase().includes("slug")) {
    return "Bu slug zaten başka bir okul tarafından kullanılıyor.";
  }

  return error.message;
}

function getUploadErrorMessage(error: Error) {
  const message = error.message.toLowerCase();

  if (message.includes("bucket") || message.includes("not found")) {
    return "Görsel yükleme alanı bulunamadı. Supabase storage ayarlarını kontrol edin.";
  }

  if (message.includes("payload") || message.includes("too large")) {
    return "Görsel dosyası çok büyük. Daha küçük bir dosya yükleyin.";
  }

  return error.message;
}

function redirectToAdminWithSuccess(message: string) {
  redirect(`/admin?success=${encodeURIComponent(message)}`);
}

function getRequiredString(formData: FormData, key: string, label: string) {
  const value = String(formData.get(key) ?? "").trim();

  if (!value) {
    throw new SchoolFormError(`${label} zorunludur.`);
  }

  return value;
}

function readSchoolBasics(formData: FormData) {
  return {
    name: getRequiredString(formData, "name", "Okul adı"),
    slug: getNormalizedSlug(formData),
    type: getRequiredString(formData, "type", "Tür"),
    district: getRequiredString(formData, "district", "İlçe"),
    logo: getRequiredString(formData, "logo", "Logo"),
    color: getRequiredString(formData, "color", "Renk sınıfı"),
    description: getRequiredString(formData, "description", "Açıklama"),
  };
}

async function ensureUniqueSlug(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  slug: string,
  currentSchoolId?: number,
) {
  const { data, error } = await supabase
    .from("schools")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    throw new SchoolFormError(error.message);
  }

  if (data && data.id !== currentSchoolId) {
    throw new SchoolFormError("Bu slug zaten başka bir okul tarafından kullanılıyor.");
  }
}

async function uploadSchoolImage(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  slug: string,
  file: File | null,
) {
  if (!file || file.size === 0) {
    return null;
  }

  if (!file.type.startsWith("image/")) {
    throw new Error("Yuklenen dosya bir gorsel olmali.");
  }

  if (file.size > maxImageSize) {
    throw new Error("Görsel dosyası en fazla 5 MB olabilir.");
  }

  const fileExt = file.name.includes(".")
    ? file.name.split(".").pop()
    : "jpg";
  const fileName = `${slug}-${Date.now()}-${sanitizeFileName(file.name.replace(/\.[^/.]+$/, ""))}.${fileExt}`;
  const filePath = `schools/${fileName}`;
  const fileBuffer = new Uint8Array(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from("school-images")
    .upload(filePath, fileBuffer, {
      contentType: file.type || "image/jpeg",
      upsert: true,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = supabase.storage.from("school-images").getPublicUrl(filePath);
  return data.publicUrl;
}

async function syncSchoolVocationalFields(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  schoolId: number,
  vocationalFieldIds: number[],
) {
  const { error } = await supabase.rpc("admin_replace_school_relations", {
    p_school_id: schoolId,
    p_field_ids: [...new Set(vocationalFieldIds)],
  });
  if (error) throw new Error(error.message);
}

export async function createSchool(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();

  if (!profile) {
    redirect("/admin");
  }

  const validationError = validateAdminForm(formData, schoolFormRules.createSchool);
  if (validationError) return { success: false, message: validationError };

  let basics: ReturnType<typeof readSchoolBasics>;
  try {
    basics = readSchoolBasics(formData);
    await ensureUniqueSlug(supabase, basics.slug);
  } catch (error) {
    if (error instanceof SchoolFormError) return { success: false, message: error.message };
    throw error;
  }
  const { name, slug, type, district, logo, color, description } = basics;
  const vocationalFieldIds = toNumberArray(
    formData.getAll("vocational_field_ids"),
  );
  let uploadedImage: string | null = null;

  try {
    uploadedImage = await uploadSchoolImage(
      supabase,
      slug,
      formData.get("image_file") as File | null,
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? getUploadErrorMessage(error)
        : "Görsel yükleme başarısız oldu.";
    return { success: false, message };
  }

  const payload = {
    name,
    slug,
    type,
    district,
    percentile: "0",
    logo,
    color,
    description,
    address: toNullableString(formData.get("address")),
    phone: toNullableString(formData.get("phone")),
    website: toNullableString(formData.get("website")),
    images: uploadedImage ? [uploadedImage] : [],
    features: toArray(formData.get("features")),
    projects: toArray(formData.get("projects")),
    languages: toArray(formData.get("languages")),
    is_active: toBoolean(formData.get("is_active")),
    programs: programsForSave(type, formData.getAll("programs")),
    placement_type: String(formData.get("placement_type") ?? "yerel"),
    education_type: String(formData.get("education_type") ?? "normal"),
    boarding_type: String(formData.get("boarding_type") ?? "yok"),
    transportation_info: toNullableString(formData.get("transportation_info")),
    school_hours_start: toNullableString(formData.get("school_hours_start")),
    school_hours_end: toNullableString(formData.get("school_hours_end")),
    school_hours_note: toNullableString(formData.get("school_hours_note")),
    other_info: toNullableString(formData.get("other_info")),
    institution_code: toNullableString(formData.get("institution_code")),
    ...locationColumns(formData),
  };

  const { data, error } = await supabase
    .from("schools")
    .insert(payload)
    .select("id")
    .single();

  if (error) {
    return { success: false, message: getActionErrorMessage(error) };
  }

  try {
    await syncSchoolVocationalFields(supabase, data.id, vocationalFieldIds);
  } catch (error) {
    await supabase.from("schools").delete().eq("id", data.id);
    const message =
      error instanceof Error ? error.message : "Meslek alanları kaydedilemedi.";
    return { success: false, message };
  }

  revalidatePath("/admin");
  revalidatePath("/okullar");
  revalidatePath("/alanlar");
  revalidatePath("/sitemap.xml");
  redirectToAdminWithSuccess("Okul başarıyla eklendi.");
  return { success: true, message: "Okul başarıyla eklendi." };
}

export async function updateSchool(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();

  if (!profile) {
    redirect("/admin");
  }

  const validationError = validateAdminForm(formData, schoolFormRules.updateSchool);
  if (validationError) return { success: false, message: validationError };

  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, message: "Geçersiz okul kaydı." };
  }

  let basics: ReturnType<typeof readSchoolBasics>;
  try {
    basics = readSchoolBasics(formData);
    await ensureUniqueSlug(supabase, basics.slug, id);
  } catch (error) {
    if (error instanceof SchoolFormError) return { success: false, message: error.message };
    throw error;
  }
  const { name, slug, type, district, logo, color, description } = basics;
  const currentImage = String(formData.get("current_image") ?? "").trim();
  const removeImage = formData.get("remove_image") === "on";
  let uploadedImage: string | null = null;

  try {
    uploadedImage = await uploadSchoolImage(
      supabase,
      slug,
      formData.get("image_file") as File | null,
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? getUploadErrorMessage(error)
        : "Görsel yükleme başarısız oldu.";
    return { success: false, message };
  }

  const payload = {
    name,
    slug,
    type,
    district,
    logo,
    color,
    description,
    images: uploadedImage
      ? [uploadedImage]
      : removeImage
        ? []
        : currentImage
          ? [currentImage]
          : [],
    features: toArray(formData.get("features")),
    languages: toArray(formData.get("languages")),
    is_active: toBoolean(formData.get("is_active")),
    programs: programsForSave(type, formData.getAll("programs")),
    placement_type: String(formData.get("placement_type") ?? "yerel"),
    education_type: String(formData.get("education_type") ?? "normal"),
    boarding_type: String(formData.get("boarding_type") ?? "yok"),
    school_hours_start: toNullableString(formData.get("school_hours_start")),
    school_hours_end: toNullableString(formData.get("school_hours_end")),
    school_hours_note: toNullableString(formData.get("school_hours_note")),
    institution_code: toNullableString(formData.get("institution_code")),
    updated_at: new Date().toISOString(),
  };

  const { data: updatedRows, error } = await supabase
    .from("schools")
    .update(payload)
    .eq("id", id)
    .select("id");

  if (error) {
    return { success: false, message: getActionErrorMessage(error) };
  }

  // RLS / yetki sorunu: update hata vermez ama 0 satır etkiler.
  if (!updatedRows || updatedRows.length === 0) {
    return {
      success: false,
      message:
        "Kayıt güncellenemedi (0 satır etkilendi). Veritabanında 'schools' tablosu için admin yazma (RLS) yetkisi tanımlı olmayabilir.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/okullar");
  revalidatePath("/alanlar");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/okullar/${payload.slug}`);
  revalidatePath(`/admin/okullar/${payload.slug}/duzenle`);
  return { success: true, message: "Temel bilgiler kaydedildi." };
}

export async function deleteSchool(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  const returnTo = safeAdminReturn(formData.get("return_to"), ["okul"]);

  if (!profile) {
    redirect("/admin");
  }

  const validationError = validateAdminForm(formData, schoolFormRules.deleteSchool);
  if (validationError) redirect(withFlash(returnTo, "error", validationError));

  const id = Number(formData.get("id"));

  if (!Number.isInteger(id) || id <= 0) {
    redirect(withFlash(returnTo, "error", "Geçersiz okul kaydi."));
  }

  const { data: school, error: schoolError } = await supabase
    .from("schools")
    .select("id, slug, school_vocational_fields(vocational_field_id)")
    .eq("id", id)
    .maybeSingle();

  if (schoolError || !school) {
    redirect(withFlash(returnTo, "error", "Okul bulunamadı."));
  }

  // One DELETE statement: FK cascades are atomic. If the database cannot
  // delete a relation, the school and all existing relations remain intact.
  const { error: deleteError } = await supabase.from("schools")
    .delete().eq("id", id).select("id").single();
  if (deleteError) {
    redirect(withFlash(returnTo, "error", deleteError.message));
  }

  revalidatePath("/admin");
  revalidatePath("/okullar");
  revalidatePath("/alanlar");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/okullar/${school.slug}`);
  redirect(withFlash(returnTo, "success", "Okul başarıyla silindi."));
}

export async function toggleSchoolStatus(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  const returnTo = safeAdminReturn(formData.get("return_to"));

  if (!profile) {
    redirect("/admin");
  }

  const validationError = validateAdminForm(formData, schoolFormRules.toggleSchoolStatus);
  if (validationError) redirect(withFlash(returnTo, "error", validationError));

  const id = Number(formData.get("id"));
  const nextStatus = formData.get("is_active") === "true";

  if (!Number.isInteger(id) || id <= 0) {
    redirect(withFlash(returnTo, "error", "Geçersiz okul kaydi."));
  }

  const { data: school, error: schoolError } = await supabase
    .from("schools")
    .select("id, slug")
    .eq("id", id)
    .maybeSingle();

  if (schoolError || !school) {
    redirect(withFlash(returnTo, "error", "Okul bulunamadı."));
  }

  const { error } = await supabase
    .from("schools")
    .update({ is_active: nextStatus })
    .eq("id", id).select("id").single();

  if (error) {
    redirect(withFlash(returnTo, "error", error.message));
  }

  revalidatePath("/admin");
  revalidatePath("/okullar");
  revalidatePath("/alanlar");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/okullar/${school.slug}`);
  redirect(withFlash(returnTo, "success",
    nextStatus ? "Okul aktif hale getirildi." : "Okul pasif hale getirildi.",
  ));
}

export async function bulkUpdateSchoolStatus(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  const returnTo = safeAdminReturn(formData.get("return_to"));

  if (!profile) {
    redirect("/admin");
  }

  const validationError = validateAdminForm(formData, schoolFormRules.bulkUpdateSchoolStatus);
  if (validationError) redirect(withFlash(returnTo, "error", validationError));

  const ids = toNumberArray(formData.getAll("ids"));
  const nextStatus = formData.get("is_active") === "true";

  if (ids.length === 0) {
    redirect(withFlash(returnTo, "error", "İşlem için okul seçin."));
  }

  const { data: schools, error: schoolsError } = await supabase
    .from("schools")
    .select("id, slug")
    .in("id", ids);

  if (schoolsError) {
    redirect(withFlash(returnTo, "error", schoolsError.message));
  }

  if ((schools ?? []).length === 0) {
    redirect(withFlash(returnTo, "error", "Seçilen okullar bulunamadı."));
  }

  const validIds = (schools ?? []).map((school) => school.id);

  if (validIds.length !== ids.length) {
    redirect(withFlash(returnTo, "error", "Seçilen okullardan bazıları bulunamadı. Listeyi yenileyip tekrar deneyin."));
  }

  const { error } = await supabase
    .from("schools")
    .update({ is_active: nextStatus })
    .in("id", validIds);

  if (error) {
    redirect(withFlash(returnTo, "error", error.message));
  }

  revalidatePath("/admin");
  revalidatePath("/okullar");
  revalidatePath("/alanlar");
  revalidatePath("/sitemap.xml");
  for (const school of schools ?? []) {
    revalidatePath(`/okullar/${school.slug}`);
  }

  redirect(withFlash(returnTo, "success",
    `${validIds.length} okul ${nextStatus ? "aktif" : "pasif"} hale getirildi.`,
  ));
}

// ─────────────────────────────────────────────────────────────────
// Yardımcı: okul slug'ını ID'den çek
// ─────────────────────────────────────────────────────────────────

async function getSchoolSlug(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  schoolId: number,
): Promise<string> {
  const { data } = await supabase
    .from("schools")
    .select("slug")
    .eq("id", schoolId)
    .maybeSingle();
  return data?.slug ?? "";
}

function redirectToTab(slug: string, tab: string, success?: string) {
  const base = `/admin/okullar/${slug}/duzenle?tab=${tab}`;
  if (success) {
    return redirect(`${base}&success=${encodeURIComponent(success)}`);
  }
  return redirect(base);
}

// ─────────────────────────────────────────────────────────────────
// İletişim (Tab 2) — kısmi güncelleme
// ─────────────────────────────────────────────────────────────────

export async function updateSchoolContact(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.updateSchoolContact);
  if (validationError) return { success: false, message: validationError };

  const id = Number(formData.get("school_id"));
  if (!Number.isInteger(id) || id <= 0) return { success: false, message: "Geçersiz okul kaydı." };

  const { error } = await supabase
    .from("schools")
    .update({
      address: toNullableString(formData.get("address")),
      phone: toNullableString(formData.get("phone")),
      website: toNullableString(formData.get("website")),
      transportation_info: toNullableString(formData.get("transportation_info")),
      ...locationColumns(formData),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id).select("id").single();

  if (error) return { success: false, message: error.message };

  const slug = await getSchoolSlug(supabase, id);
  revalidatePath(`/okullar/${slug}`);
  revalidatePath(`/admin/okullar/${slug}/duzenle`);
  return { success: true, message: "İletişim bilgileri kaydedildi." };
}

// ─────────────────────────────────────────────────────────────────
// Diğer Bilgiler (Tab 8) — kısmi güncelleme
// ─────────────────────────────────────────────────────────────────

export async function updateSchoolOtherInfo(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.updateSchoolOtherInfo);
  if (validationError) return { success: false, message: validationError };

  const id = Number(formData.get("school_id"));
  if (!Number.isInteger(id) || id <= 0) return { success: false, message: "Geçersiz okul kaydı." };

  const { error } = await supabase
    .from("schools")
    .update({
      other_info: toNullableString(formData.get("other_info")),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id).select("id").single();

  if (error) return { success: false, message: error.message };

  const slug = await getSchoolSlug(supabase, id);
  revalidatePath(`/okullar/${slug}`);
  revalidatePath(`/admin/okullar/${slug}/duzenle`);
  return { success: true, message: "Bilgiler kaydedildi." };
}

// ─────────────────────────────────────────────────────────────────
// Puanlar — Tab 3
// ─────────────────────────────────────────────────────────────────

export async function upsertSchoolScore(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.upsertSchoolScore);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  const year = Number(formData.get("year"));
  if (!Number.isInteger(schoolId) || schoolId <= 0 || !Number.isInteger(year) || year < 2000 || year > 2100) redirect("/admin");

  const id = String(formData.get("id") ?? "").trim() || null;
  const scope = parseScoreScope(String(formData.get("scope") ?? "").trim());
  if (!scope) redirect(`/admin?error=${encodeURIComponent("Puan kapsamı geçersiz; sayfayı yenileyip tekrar deneyin.")}`);
  const vocationalFieldId = scope.fieldId;

  const toOptionalNumeric = (key: string) => {
    const value = parseImportNumber(formData.get(key), key === "lgs_score" ? 500 : 100);
    if (value === null) redirect(`/admin?error=${encodeURIComponent("OBP ve yüzdelik 0–100, LGS 0–500 arasında olmalıdır.")}`);
    return value ?? null;
  };

  const payload = {
    school_id: schoolId,
    year,
    vocational_field_id: vocationalFieldId,
    program: scope.program,
    obp_score: toOptionalNumeric("obp_score"),
    lgs_score: toOptionalNumeric("lgs_score"),
    percentile: toOptionalNumeric("percentile"),
  };

  if (payload.obp_score === null && payload.lgs_score === null && payload.percentile === null) {
    redirect(`/admin?error=${encodeURIComponent("En az bir puan girin. Kaydı kaldırmak için silme işlemini kullanın.")}`);
  }
  if (vocationalFieldId !== null) {
    const { data: field, error: fieldError } = await supabase.from("school_vocational_fields")
      .select("vocational_field_id").eq("school_id", schoolId)
      .eq("vocational_field_id", vocationalFieldId).maybeSingle();
    if (fieldError || !field) redirect(`/admin?error=${encodeURIComponent("Seçilen meslek alanı bu okula bağlı değil veya doğrulanamadı. Meslek alanlarını kontrol edin.")}`);
  }
  if (scope.program !== null) {
    const { data: schoolRow, error: programError } = await supabase.from("schools")
      .select("programs").eq("id", schoolId).maybeSingle();
    const programs = (schoolRow?.programs ?? []) as string[];
    if (programError || !programs.includes(scope.program)) {
      redirect(`/admin?error=${encodeURIComponent("Seçilen program bu okula tanımlı değil. Önce Temel bilgiler sekmesinde programı işaretleyin.")}`);
    }
  }

  let error;
  if (id) {
    ({ error } = await supabase.from("school_scores").update(payload).eq("id", id).eq("school_id", schoolId).select("id").single());
  } else {
    ({ error } = await supabase.from("school_scores").insert(payload));
  }

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "puanlar", `${year} puanları kaydedildi.`);
}

export async function deleteSchoolScore(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.deleteSchoolScore);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));

  const { error } = await supabase.from("school_scores").delete().eq("id", id).eq("school_id", schoolId).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "puanlar", "Puan kaydı silindi.");
}

// ─────────────────────────────────────────────────────────────────
// Kontenjan — Tab 3
// ─────────────────────────────────────────────────────────────────

export async function upsertSchoolQuota(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.upsertSchoolQuota);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  const year = Number(formData.get("year"));
  if (!Number.isInteger(schoolId) || schoolId <= 0 || !Number.isInteger(year) || year < 2000 || year > 2100) redirect("/admin");

  const toOptionalInt = (key: string) => {
    const value = parseImportNumber(formData.get(key), 100000, true);
    if (value === null) redirect(`/admin?error=${encodeURIComponent("Kontenjan negatif olmayan bir tam sayı olmalıdır.")}`);
    return value ?? null;
  };

  const sinavliCount = toOptionalInt("sinavli_count");
  const sinavsizCount = toOptionalInt("sinavsiz_count");
  if (sinavliCount === null && sinavsizCount === null) {
    redirect(`/admin?error=${encodeURIComponent("En az bir kontenjan girin. Kaydı kaldırmak için silme işlemini kullanın.")}`);
  }
  const { error } = await supabase.from("school_quotas").upsert(
    {
      school_id: schoolId,
      year,
      sinavli_count: sinavliCount,
      sinavsiz_count: sinavsizCount,
    },
    { onConflict: "school_id,year" },
  );

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "puanlar", `${year} kontenjanı kaydedildi.`);
}

export async function deleteSchoolQuota(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.deleteSchoolQuota);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));

  const { error } = await supabase.from("school_quotas").delete().eq("id", id).eq("school_id", schoolId).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "puanlar", "Kontenjan kaydı silindi.");
}

// ─────────────────────────────────────────────────────────────────
// Tesisler — Tab 4
// ─────────────────────────────────────────────────────────────────

export async function syncSchoolFacilities(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.syncSchoolFacilities);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  if (!schoolId) redirect("/admin");

  const facilityIds = formData.getAll("facility_ids").map(String).filter(Boolean);

  const { error } = await supabase.rpc("admin_replace_school_relations", {
    p_school_id: schoolId,
    p_facility_ids: [...new Set(facilityIds)],
  });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "tesisler", "Tesisler kaydedildi.");
}

export async function addSchoolFacility(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.addSchoolFacility);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const name = toNullableString(formData.get("name"));
  if (!name) redirect("/admin");

  const { error } = await supabase.from("facilities").insert({ name });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  redirect(`/admin/okullar`);
}

// ─────────────────────────────────────────────────────────────────
// Meslek Alanları & Dallar — Tab 5
// ─────────────────────────────────────────────────────────────────

export async function syncSchoolVocationalFull(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.syncSchoolVocationalFull);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  if (!schoolId) redirect("/admin");

  const fieldIds = toNumberArray(formData.getAll("vocational_field_ids"));
  const branchIds = formData.getAll("branch_ids").map(String).filter(Boolean);

  const { error } = await supabase.rpc("admin_replace_school_relations", {
    p_school_id: schoolId,
    p_field_ids: fieldIds,
    p_branch_ids: [...new Set(branchIds)],
  });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "meslekler", "Meslek alanları ve dallar kaydedildi.");
}

export async function addVocationalBranch(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.addVocationalBranch);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const fieldId = Number(formData.get("vocational_field_id"));
  const name = toNullableString(formData.get("name"));
  if (!fieldId || !name) redirect("/admin");

  const { error } = await supabase
    .from("vocational_branches")
    .insert({ vocational_field_id: fieldId, name });

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);
  redirect(`?tab=meslekler`);
}

// ─────────────────────────────────────────────────────────────────
// Burslar — Tab 6
// ─────────────────────────────────────────────────────────────────

export async function addSchoolScholarship(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.addSchoolScholarship);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  const title = toNullableString(formData.get("title"));
  if (!schoolId || !title) redirect("/admin");

  const { data: existing } = await supabase
    .from("school_scholarships")
    .select("order_index")
    .eq("school_id", schoolId)
    .order("order_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = (existing?.order_index ?? -1) + 1;

  const { error } = await supabase.from("school_scholarships").insert({
    school_id: schoolId,
    title,
    description: toNullableString(formData.get("description")),
    amount_info: toNullableString(formData.get("amount_info")),
    order_index: nextOrder,
  });

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "burslar", "Burs eklendi.");
}

export async function updateSchoolScholarship(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.updateSchoolScholarship);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));
  const title = toNullableString(formData.get("title"));
  if (!title) redirect(`/admin`);

  const { error } = await supabase
    .from("school_scholarships")
    .update({
      title,
      description: toNullableString(formData.get("description")),
      amount_info: toNullableString(formData.get("amount_info")),
    })
    .eq("id", id).eq("school_id", schoolId).select("id").single();

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "burslar", "Burs güncellendi.");
}

export async function deleteSchoolScholarship(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.deleteSchoolScholarship);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));

  const { error } = await supabase.from("school_scholarships").delete().eq("id", id).eq("school_id", schoolId).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "burslar", "Burs silindi.");
}

export async function reorderSchoolScholarship(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.reorderSchoolScholarship);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));
  const direction = String(formData.get("direction") ?? "");

  const { data: items } = await supabase
    .from("school_scholarships")
    .select("id, order_index")
    .eq("school_id", schoolId)
    .order("order_index");

  if (!items) redirect(`/admin/okullar`);

  const idx = items.findIndex((i) => i.id === id);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= items.length) redirect(`?tab=burslar`);

  const a = items[idx];
  const b = items[swapIdx];

  await supabase.from("school_scholarships").update({ order_index: b.order_index }).eq("id", a.id);
  await supabase.from("school_scholarships").update({ order_index: a.order_index }).eq("id", b.id);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirect(`/admin/okullar/${slug}/duzenle?tab=burslar`);
}

// ─────────────────────────────────────────────────────────────────
// Projeler — Tab 7
// ─────────────────────────────────────────────────────────────────

async function uploadProjectImage(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  schoolSlug: string,
  file: File | null,
): Promise<string | null> {
  if (!file || file.size === 0) return null;
  if (!file.type.startsWith("image/")) throw new Error("Görsel dosyası gerekli.");
  if (file.size > maxImageSize) throw new Error("Görsel en fazla 5 MB olabilir.");

  const ext = file.name.split(".").pop() ?? "jpg";
  const fileName = `projects/${schoolSlug}-${Date.now()}.${ext}`;
  const buffer = new Uint8Array(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from("school-images")
    .upload(fileName, buffer, { contentType: file.type, upsert: true });

  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("school-images").getPublicUrl(fileName);
  return data.publicUrl;
}

export async function addSchoolProject(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.addSchoolProject);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const schoolId = Number(formData.get("school_id"));
  const title = toNullableString(formData.get("title"));
  if (!schoolId || !title) redirect("/admin");

  const slug = await getSchoolSlug(supabase, schoolId);

  let imageUrl: string | null = null;
  try {
    imageUrl = await uploadProjectImage(supabase, slug, formData.get("image_file") as File | null);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Görsel yüklenemedi.";
    redirect(`/admin?error=${encodeURIComponent(msg)}`);
  }

  const { data: existing } = await supabase
    .from("school_projects")
    .select("order_index")
    .eq("school_id", schoolId)
    .order("order_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("school_projects").insert({
    school_id: schoolId,
    title,
    description: toNullableString(formData.get("description")),
    link_url: toNullableString(formData.get("link_url")),
    image_url: imageUrl,
    order_index: (existing?.order_index ?? -1) + 1,
  });

  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "projeler", "Proje eklendi.");
}

export async function updateSchoolProject(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.updateSchoolProject);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));
  const title = toNullableString(formData.get("title"));
  if (!title) redirect("/admin");

  const slug = await getSchoolSlug(supabase, schoolId);

  let imageUrl: string | null = null;
  try {
    imageUrl = await uploadProjectImage(supabase, slug, formData.get("image_file") as File | null);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Görsel yüklenemedi.";
    redirect(`/admin?error=${encodeURIComponent(msg)}`);
  }

  const updateData: Record<string, unknown> = {
    title,
    description: toNullableString(formData.get("description")),
    link_url: toNullableString(formData.get("link_url")),
  };
  if (imageUrl) updateData.image_url = imageUrl;

  const { error } = await supabase.from("school_projects").update(updateData).eq("id", id).eq("school_id", schoolId).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "projeler", "Proje güncellendi.");
}

export async function deleteSchoolProject(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.deleteSchoolProject);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));

  const { error } = await supabase.from("school_projects").delete().eq("id", id).eq("school_id", schoolId).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirectToTab(slug, "projeler", "Proje silindi.");
}

export async function reorderSchoolProject(formData: FormData) {
  const { supabase, profile } = await requireAdmin();
  if (!profile) redirect("/admin");

  const validationError = validateAdminForm(formData, schoolFormRules.reorderSchoolProject);
  if (validationError) redirect(`/admin?error=${encodeURIComponent(validationError)}`);

  const id = String(formData.get("id") ?? "");
  const schoolId = Number(formData.get("school_id"));
  const direction = String(formData.get("direction") ?? "");

  const { data: items } = await supabase
    .from("school_projects")
    .select("id, order_index")
    .eq("school_id", schoolId)
    .order("order_index");

  if (!items) redirect(`?tab=projeler`);

  const idx = items.findIndex((i) => i.id === id);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= items.length) redirect(`?tab=projeler`);

  const a = items[idx];
  const b = items[swapIdx];

  await supabase.from("school_projects").update({ order_index: b.order_index }).eq("id", a.id);
  await supabase.from("school_projects").update({ order_index: a.order_index }).eq("id", b.id);

  const slug = await getSchoolSlug(supabase, schoolId);
  revalidatePath(`/okullar/${slug}`);
  redirect(`/admin/okullar/${slug}/duzenle?tab=projeler`);
}
