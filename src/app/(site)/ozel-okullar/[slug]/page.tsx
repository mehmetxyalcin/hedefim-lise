import type { Metadata } from "next";
import { DEFAULT_SHARE_IMAGE } from "@/lib/page-metadata";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import "leaflet/dist/leaflet.css";
import { PrivateSchoolPage } from "@/components/private-schools/PrivateSchoolPage";
import { getLivePrivateSchool } from "@/lib/private-schools-data";
import { PRIVATE_SCHOOLS_PATH } from "@/lib/private-schools";
import { getSiteUrlWithPath } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  await connection();
  const school = await getLivePrivateSchool(slug);
  if (!school) return { title: "Sayfa bulunamadı", robots: { index: false, follow: false } };

  const path = `${PRIVATE_SCHOOLS_PATH}/${school.slug}`;
  const description = (school.summary || `${school.name}, ${school.district} / Mersin.`).slice(0, 160);
  const image = school.coverImageUrl ?? school.photos[0]?.imageUrl;
  return {
    title: `${school.name} (tanıtım)`,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${school.name} | Hedefim Lise`,
      description,
      url: path,
      type: "website",
      images: [image ? { url: getSiteUrlWithPath(image), alt: school.name } : DEFAULT_SHARE_IMAGE],
    },
  };
}

// Her istekte okunur: reklam günü biten okulun sayfası hemen kapanır.
export default async function OzelOkulPage({ params }: Props) {
  const { slug } = await params;
  await connection();
  const school = await getLivePrivateSchool(slug);
  if (!school) notFound();
  return <PrivateSchoolPage school={school} canonicalUrl={getSiteUrlWithPath(`${PRIVATE_SCHOOLS_PATH}/${school.slug}`)} />;
}
