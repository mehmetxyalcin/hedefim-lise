import { schoolCoordinates, type SchoolCoordinates } from "@/lib/coordinates";

// Özel okul (ücretli tanıtım). Devlet okulu modelinden (types/school.ts)
// bilinçli olarak ayrıdır: puan, OBP, tercih alanı yoktur.

export type PrivateSchoolPhoto = { id: string; imageUrl: string; altText: string | null; sortOrder: number };

export type PrivateSchool = {
  id: string;
  slug: string;
  name: string;
  district: string;
  address: string | null;
  coordinates: SchoolCoordinates | null;
  summary: string;
  description: string;
  programs: string[];
  coverImageUrl: string | null;
  logoUrl: string | null;
  videoUrl: string | null;
  admissionNote: string | null;
  scholarshipNote: string | null;
  tuitionNote: string | null;
  facilitiesNote: string | null;
  languages: string[];
  hasTransport: boolean | null;
  hasMeals: boolean | null;
  hasBoarding: boolean | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  email: string | null;
  instagram: string | null;
  isPublished: boolean;
  adStartsOn: string;
  adEndsOn: string;
  showInStrips: boolean;
  photos: PrivateSchoolPhoto[];
};

/** Şerit ve liste kartı: ziyaretçiye giden en küçük alan kümesi. */
export type PrivateSchoolCard = {
  id: string;
  slug: string;
  name: string;
  district: string;
  summary: string;
  programs: string[];
  coverImageUrl: string | null;
  logoUrl: string | null;
  adEndsOn: string;
};

export type PrivateSchoolPhotoRow = { id: string; image_url: string; alt_text: string | null; sort_order: number };

export type PrivateSchoolRow = {
  id: string;
  slug: string;
  name: string;
  district: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  summary: string | null;
  description: string | null;
  programs: string[] | null;
  cover_image_url: string | null;
  logo_url: string | null;
  video_url: string | null;
  admission_note: string | null;
  scholarship_note: string | null;
  tuition_note: string | null;
  facilities_note: string | null;
  languages: string[] | null;
  has_transport: boolean | null;
  has_meals: boolean | null;
  has_boarding: boolean | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  email: string | null;
  instagram: string | null;
  is_published: boolean;
  ad_starts_on: string;
  ad_ends_on: string;
  show_in_strips: boolean;
  private_school_photos?: PrivateSchoolPhotoRow[] | null;
};

// Sözleşme notu ayrı tabloda; ziyaretçi sorgusu ona hiç dokunmaz.
export const PRIVATE_SCHOOL_SELECT =
  "id, slug, name, district, address, latitude, longitude, summary, description, programs, cover_image_url, logo_url, video_url, admission_note, scholarship_note, tuition_note, facilities_note, languages, has_transport, has_meals, has_boarding, phone, whatsapp, website, email, instagram, is_published, ad_starts_on, ad_ends_on, show_in_strips, private_school_photos(id, image_url, alt_text, sort_order)";

const text = (value: string | null | undefined) => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
};

export function mapPrivateSchool(row: PrivateSchoolRow): PrivateSchool {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    district: row.district,
    address: text(row.address),
    coordinates: schoolCoordinates(row.latitude, row.longitude),
    summary: (row.summary ?? "").trim(),
    description: (row.description ?? "").trim(),
    programs: (row.programs ?? []).filter(Boolean),
    coverImageUrl: text(row.cover_image_url),
    logoUrl: text(row.logo_url),
    videoUrl: text(row.video_url),
    admissionNote: text(row.admission_note),
    scholarshipNote: text(row.scholarship_note),
    tuitionNote: text(row.tuition_note),
    facilitiesNote: text(row.facilities_note),
    languages: (row.languages ?? []).filter(Boolean),
    hasTransport: row.has_transport,
    hasMeals: row.has_meals,
    hasBoarding: row.has_boarding,
    phone: text(row.phone),
    whatsapp: text(row.whatsapp),
    website: text(row.website),
    email: text(row.email),
    instagram: text(row.instagram),
    isPublished: row.is_published,
    adStartsOn: row.ad_starts_on,
    adEndsOn: row.ad_ends_on,
    showInStrips: row.show_in_strips,
    photos: (row.private_school_photos ?? [])
      .map((photo) => ({ id: photo.id, imageUrl: photo.image_url, altText: text(photo.alt_text), sortOrder: photo.sort_order }))
      .sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

export function toCard(school: PrivateSchool): PrivateSchoolCard {
  return {
    id: school.id,
    slug: school.slug,
    name: school.name,
    district: school.district,
    summary: school.summary,
    programs: school.programs,
    coverImageUrl: school.coverImageUrl ?? school.photos[0]?.imageUrl ?? null,
    logoUrl: school.logoUrl,
    adEndsOn: school.adEndsOn,
  };
}
