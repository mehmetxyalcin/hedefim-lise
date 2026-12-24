import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import "leaflet/dist/leaflet.css";
import { getSchoolWithDetails } from "@/lib/supabase/schoolDetail";
import { findSchoolSlugInHistory } from "@/lib/supabase/slugHistory";
import { createVisitorClient } from "@/lib/supabase/visitor";
import { SchoolDetail } from "@/components/school/SchoolDetail";
import { DEFAULT_SHARE_IMAGE, schoolTitle } from "@/lib/page-metadata";
import { getSiteUrlWithPath } from "@/lib/site";

type OkulDetayPageProps = {
  params: Promise<{ slug: string }>;
};

function truncateDescription(value: string, maxLength = 155) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trim()}…`;
}

export async function generateMetadata({ params }: OkulDetayPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createVisitorClient();
  const { data } = await supabase
    .from("schools")
    .select("name, slug, type, district, description, images, is_active")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (!data) {
    return { title: "Okul bulunamadı", robots: { index: false, follow: false } };
  }

  const desc = data.description?.trim()
    ? data.description
    : `${data.name}, ${data.district} ilçesinde yer alan ${data.type} türünde bir okuldur.`;

  const description = truncateDescription(desc);
  const path = `/okullar/${data.slug}`;
  const title = schoolTitle(data.name, data.district);
  const image = Array.isArray(data.images) ? data.images[0] : undefined;
  const absoluteImage = image ? getSiteUrlWithPath(image) : undefined;

  return {
    // Kök yerleşimin şablonu "| Hedefim Lise" ekini kendisi koyar.
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${title} | Hedefim Lise`,
      description,
      type: "article",
      url: path,
      images: [absoluteImage ? { url: absoluteImage, alt: data.name } : DEFAULT_SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [absoluteImage ?? DEFAULT_SHARE_IMAGE.url],
    },
  };
}

export default async function OkulDetayPage({ params }: OkulDetayPageProps) {
  const { slug } = await params;
  const school = await getSchoolWithDetails(slug);

  if (school) return <SchoolDetail school={school} />;

  // Slug düzeltilmeden önce (migration 013) paylaşılmış veya dizine
  // girmiş adresler burada yakalanır. permanentRedirect throw ettiği
  // için try/catch dışında, aramadan sonra çağrılıyor.
  const currentSlug = await findSchoolSlugInHistory(slug);
  if (currentSlug) permanentRedirect(`/okullar/${currentSlug}`);

  notFound();
}
