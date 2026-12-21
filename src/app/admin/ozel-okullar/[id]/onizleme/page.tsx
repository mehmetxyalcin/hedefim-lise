import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { requireAdmin } from "@/lib/admin-auth";
import { loadAdminPrivateSchool } from "@/lib/admin-private-school-data";
import { AD_STATUS_LABELS, adStatus, istanbulToday } from "@/lib/private-schools";
import { PrivateSchoolPage } from "@/components/private-schools/PrivateSchoolPage";

export const metadata: Metadata = {
  title: "Özel okul önizlemesi | Yönetim",
  robots: { index: false, follow: false },
};

type PageProps = { params: Promise<{ id: string }> };

// Ziyaretçi sayfasının aynısı, yayın durumundan bağımsız. Sayaç gönderilmez.
export default async function AdminPrivateSchoolPreviewPage({ params }: PageProps) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const loaded = await loadAdminPrivateSchool(supabase, id);
  if (!loaded) notFound();
  const { school } = loaded;
  const status = AD_STATUS_LABELS[adStatus(school, istanbulToday())];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-admin-line bg-admin-surface px-5 py-3 text-[13px] text-admin-muted">
        <Link href={`/admin/ozel-okullar/${school.id}/duzenle`} className="inline-flex items-center gap-1.5 font-semibold text-admin-ink hover:underline">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Düzenlemeye dön
        </Link>
        <span>
          Önizleme · Durum: <strong className="text-admin-ink">{status}</strong> · Reklam {school.adStartsOn} – {school.adEndsOn}. Bu görünümde sayaç çalışmaz.
        </span>
      </div>
      <PrivateSchoolPage school={school} preview />
    </div>
  );
}
