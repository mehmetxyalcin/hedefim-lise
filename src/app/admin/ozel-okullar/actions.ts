"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { readPhotoChanges, readPrivateSchoolForm } from "@/lib/admin-private-schools";
import { MAX_PHOTOS, PRIVATE_SCHOOLS_PATH } from "@/lib/private-schools";
import { PRIVATE_SCHOOLS_TAG } from "@/lib/private-schools-data";

export type PrivateSchoolFormState =
  | { success: false; message: string }
  | { success: true; message: string; savedAt: number }
  | null;

type AdminClient = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

const LIST_PATH = "/admin/ozel-okullar";
const BUCKET = "school-images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// SVG betik taşıyabilir; yalnız raster görseller.
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

function fail(message: string): PrivateSchoolFormState {
  return { success: false, message };
}

function file(form: FormData, key: string): File | null {
  const value = form.get(key);
  return value instanceof File && value.size > 0 ? value : null;
}

async function uploadImage(supabase: AdminClient, image: File, slug: string, label: string): Promise<string> {
  const extension = IMAGE_TYPES[image.type];
  if (!extension) throw new Error(`${label} JPG, PNG, WebP veya AVIF olmalıdır.`);
  if (image.size > MAX_IMAGE_BYTES) throw new Error(`${label} en fazla 5 MB olabilir.`);
  const path = `private/${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, new Uint8Array(await image.arrayBuffer()), { contentType: image.type });
  if (error) throw new Error(`${label} yüklenemedi: ${error.message}`);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function refresh(...slugs: (string | null | undefined)[]) {
  revalidateTag(PRIVATE_SCHOOLS_TAG, {});
  revalidatePath(PRIVATE_SCHOOLS_PATH);
  for (const slug of new Set(slugs)) if (slug) revalidatePath(`${PRIVATE_SCHOOLS_PATH}/${slug}`);
  // Şeritler ve menü bağlantısı.
  revalidatePath("/", "layout");
  revalidatePath("/okullar");
  revalidatePath("/sitemap.xml");
  revalidatePath(LIST_PATH);
}

/**
 * Yeni kayıt veya güncelleme. Hata durumunda mesaj döner, form istemcide
 * olduğu gibi kalır (uzun metinler kaybolmaz).
 */
export async function savePrivateSchool(
  _previous: PrivateSchoolFormState,
  formData: FormData,
): Promise<PrivateSchoolFormState> {
  const { supabase } = await requireAdmin();

  const parsed = readPrivateSchoolForm(formData);
  if ("error" in parsed) return fail(parsed.error);
  const { id, record, internalNote } = parsed;
  const photos = readPhotoChanges(formData);
  const newPhotos = formData.getAll("photo_files").filter((value): value is File => value instanceof File && value.size > 0);

  let previousSlug: string | null = null;
  let existingPhotoIds: string[] = [];
  let cover: string | null = null;
  let logo: string | null = null;
  if (id) {
    const { data: existing, error } = await supabase
      .from("private_schools")
      .select("slug, cover_image_url, logo_url, private_school_photos(id)")
      .eq("id", id)
      .maybeSingle();
    if (error) return fail(`Okul okunamadı: ${error.message}`);
    if (!existing) return fail("Okul bulunamadı; silinmiş olabilir. Sayfayı yenileyin.");
    previousSlug = existing.slug;
    cover = existing.cover_image_url;
    logo = existing.logo_url;
    existingPhotoIds = ((existing.private_school_photos ?? []) as { id: string }[]).map((photo) => photo.id);
  }

  const kept = existingPhotoIds.filter((photoId) => !photos.remove.has(photoId));
  if (kept.length + newPhotos.length > MAX_PHOTOS) {
    return fail(`En fazla ${MAX_PHOTOS} fotoğraf eklenebilir. Şu an ${kept.length} fotoğraf var; en fazla ${Math.max(0, MAX_PHOTOS - kept.length)} yeni fotoğraf seçin.`);
  }

  if (formData.get("remove_cover") === "on") cover = null;
  if (formData.get("remove_logo") === "on") logo = null;
  const uploadedPhotos: string[] = [];
  try {
    const coverFile = file(formData, "cover_file");
    if (coverFile) cover = await uploadImage(supabase, coverFile, record.slug, "Kapak görseli");
    const logoFile = file(formData, "logo_file");
    if (logoFile) logo = await uploadImage(supabase, logoFile, record.slug, "Logo");
    for (const photo of newPhotos) uploadedPhotos.push(await uploadImage(supabase, photo, record.slug, "Fotoğraf"));
  } catch (error) {
    return fail(message(error, "Görsel yüklenemedi."));
  }

  const row = { ...record, cover_image_url: cover, logo_url: logo, updated_at: new Date().toISOString() };
  const result = id
    ? await supabase.from("private_schools").update(row).eq("id", id).select("id").single()
    : await supabase.from("private_schools").insert(row).select("id").single();
  if (result.error) {
    if (result.error.code === "23505") return fail(`“${record.slug}” adresi başka bir okulda kullanılıyor. Farklı bir adres girin.`);
    return fail(`Okul kaydedilemedi: ${result.error.message}`);
  }
  const schoolId: string = result.data.id;

  const contract = await supabase
    .from("private_school_contracts")
    .upsert({ private_school_id: schoolId, internal_note: internalNote, updated_at: new Date().toISOString() });
  if (contract.error) return fail(`Okul kaydedildi ama iç not kaydedilemedi: ${contract.error.message}`);

  if (photos.remove.size > 0) {
    const removed = await supabase
      .from("private_school_photos")
      .delete()
      .eq("private_school_id", schoolId)
      .in("id", [...photos.remove]);
    if (removed.error) return fail(`Okul kaydedildi ama fotoğraflar kaldırılamadı: ${removed.error.message}`);
  }

  // Sıra: formdaki sıraya göre kalanlar, ardından yeni yüklenenler.
  const ordered = [
    ...photos.order.filter((photoId) => kept.includes(photoId)),
    ...kept.filter((photoId) => !photos.order.includes(photoId)),
  ];
  for (const [index, photoId] of ordered.entries()) {
    const updated = await supabase
      .from("private_school_photos")
      .update({ sort_order: index, alt_text: photos.alts.get(photoId) || null })
      .eq("id", photoId)
      .eq("private_school_id", schoolId);
    if (updated.error) return fail(`Okul kaydedildi ama fotoğraf sırası kaydedilemedi: ${updated.error.message}`);
  }
  if (uploadedPhotos.length > 0) {
    const inserted = await supabase.from("private_school_photos").insert(
      uploadedPhotos.map((imageUrl, index) => ({
        private_school_id: schoolId,
        image_url: imageUrl,
        sort_order: ordered.length + index,
      })),
    );
    if (inserted.error) return fail(`Okul kaydedildi ama yeni fotoğraflar eklenemedi: ${inserted.error.message}`);
  }

  refresh(record.slug, previousSlug);

  const text = record.is_published ? "Okul kaydedildi; reklam tarihleri içinde sitede görünür." : "Taslak kaydedildi; sitede görünmez.";
  if (!id) redirect(`${LIST_PATH}/${schoolId}/duzenle?success=${encodeURIComponent(text)}`);
  return { success: true, message: text, savedAt: Date.now() };
}

export async function deletePrivateSchool(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
    redirect(`${LIST_PATH}?error=${encodeURIComponent("Kayıt geçersiz; sayfayı yenileyip tekrar deneyin.")}`);
  }
  const { data, error } = await supabase.from("private_schools").delete().eq("id", id).select("slug").single();
  if (error) redirect(`${LIST_PATH}?error=${encodeURIComponent(`Okul silinemedi: ${error.message}`)}`);
  refresh(data.slug);
  redirect(`${LIST_PATH}?success=${encodeURIComponent("Okul, fotoğrafları ve sayaçlarıyla birlikte silindi.")}`);
}
