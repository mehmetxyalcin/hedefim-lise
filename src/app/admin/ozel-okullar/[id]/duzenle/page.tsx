import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, ExternalLink, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminPage } from "@/components/admin/ui/AdminPage";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { FlashBanner } from "@/components/admin/ui/FlashBanner";
import { ConfirmButton } from "@/components/admin/ui/ConfirmButton";
import { adminButton } from "@/components/admin/ui/Button";
import { adminCard } from "@/components/admin/ui/styles";
import { cn } from "@/lib/cn";
import { istanbulToday, isLive } from "@/lib/private-schools";
import { loadAdminPrivateSchool } from "@/lib/admin-private-school-data";
import { PrivateSchoolForm } from "@/components/admin/private-schools/PrivateSchoolForm";
import { deletePrivateSchool, savePrivateSchool } from "../../actions";

export const metadata: Metadata = {
  title: "Özel okulu düzenle | Yönetim",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ success?: string; error?: string }>;
};

export default async function AdminEditPrivateSchoolPage({ params, searchParams }: PageProps) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const flash = searchParams ? await searchParams : undefined;
  const loaded = await loadAdminPrivateSchool(supabase, id);
  if (!loaded) notFound();
  const { school, internalNote } = loaded;

  return (
    <AdminPage width="form">
      <PageHeader
        trail={[{ label: "Özel okullar", href: "/admin/ozel-okullar" }]}
        title={school.name}
        actions={
          <>
            <Link href={`/admin/ozel-okullar/${school.id}/rapor`} className={adminButton({ variant: "ghost" })}>
              <BarChart3 aria-hidden="true" className="h-4 w-4" />
              Rapor
            </Link>
            {isLive(school, istanbulToday()) && (
              <a href={`/ozel-okullar/${school.slug}`} target="_blank" rel="noopener noreferrer" className={adminButton({ variant: "ghost" })}>
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
                Sitede aç
              </a>
            )}
          </>
        }
      />
      <FlashBanner success={flash?.success} error={flash?.error} />
      <PrivateSchoolForm key={school.id} school={school} internalNote={internalNote} action={savePrivateSchool} />

      <form action={deletePrivateSchool} className={cn(adminCard, "mt-10 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between")}>
        <input type="hidden" name="id" value={school.id} />
        <div>
          <h2 className="text-[15px] font-bold text-admin-ink">Okulu sil</h2>
          <p className="mt-1 text-[13px] text-admin-muted">
            Okul, fotoğrafları, iç notu ve sayaç geçmişi kalıcı olarak silinir. Yalnız yayından almak için durumu Taslak yapın; süresi biten reklam zaten kendiliğinden kalkar.
          </p>
        </div>
        <ConfirmButton
          message={`"${school.name}" okulunu ve tüm rapor geçmişini silmek istediğinize emin misiniz? Bu işlem geri alınmaz.`}
          className={adminButton({ variant: "danger", size: "sm" })}
        >
          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          Okulu sil
        </ConfirmButton>
      </form>
    </AdminPage>
  );
}
