import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ExternalLink, Megaphone, Plus } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminPage } from "@/components/admin/ui/AdminPage";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { FlashBanner } from "@/components/admin/ui/FlashBanner";
import { Badge, type BadgeTone } from "@/components/admin/ui/Badge";
import { EmptyState } from "@/components/admin/ui/EmptyState";
import { adminButton } from "@/components/admin/ui/Button";
import { adminCard, adminFocus } from "@/components/admin/ui/styles";
import { cn } from "@/lib/cn";
import { AD_STATUS_LABELS, adStatus, daysLeft, istanbulToday, type AdStatus } from "@/lib/private-schools";
import { clickTotal, totalsByKind } from "@/lib/admin-private-schools";
import { loadStats } from "@/lib/admin-private-school-data";
import { mapPrivateSchool, PRIVATE_SCHOOL_SELECT, type PrivateSchoolRow } from "@/types/privateSchool";

export const metadata: Metadata = {
  title: "Özel okullar | Yönetim",
  robots: { index: false, follow: false },
};

type PageProps = { searchParams?: Promise<{ success?: string; error?: string }> };

const TONES: Record<AdStatus, BadgeTone> = { live: "success", scheduled: "accent", expired: "warning", draft: "neutral" };
const ORDER: Record<AdStatus, number> = { live: 0, scheduled: 1, draft: 2, expired: 3 };

function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

function formatDay(day: string): string {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

export default async function AdminPrivateSchoolsPage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin();
  const params = searchParams ? await searchParams : undefined;
  const today = istanbulToday();
  const from = shiftDay(today, -29);

  const [{ data, error }, stats] = await Promise.all([
    supabase.from("private_schools").select(PRIVATE_SCHOOL_SELECT).order("name"),
    loadStats(supabase, from, today),
  ]);

  if (error) {
    return (
      <AdminPage width="narrow">
        <PageHeader title="Özel okullar" />
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="font-bold">Özel okul tabloları yüklenemedi</h2>
          <p className="mt-2 text-sm">Supabase üzerinde 026_private_schools.sql migration dosyasını uygulayın. Hata: {error.message}</p>
        </div>
      </AdminPage>
    );
  }

  const schools = ((data ?? []) as PrivateSchoolRow[])
    .map(mapPrivateSchool)
    .map((school) => ({ school, status: adStatus(school, today) }))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.school.name.localeCompare(b.school.name, "tr"));
  const counts = { live: 0, scheduled: 0, expired: 0, draft: 0 };
  for (const { status } of schools) counts[status] += 1;

  return (
    <AdminPage width="form">
      <PageHeader
        title="Özel okullar"
        description={`Ücretli tanıtım · ${counts.live} yayında · ${counts.scheduled} zamanlanmış · ${counts.draft} taslak · ${counts.expired} süresi dolmuş`}
        actions={
          <>
            {counts.live > 0 && (
              <a href="/ozel-okullar" target="_blank" rel="noopener noreferrer" className={adminButton({ variant: "ghost" })}>
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
                Bölümü görüntüle
              </a>
            )}
            <Link href="/admin/ozel-okullar/yeni" className={adminButton({ variant: "primary" })}>
              <Plus aria-hidden="true" className="h-4 w-4" />
              Yeni okul
            </Link>
          </>
        }
      />
      <FlashBanner success={params?.success} error={params?.error} />

      <div className={adminCard}>
        {schools.length === 0 ? (
          <EmptyState
            icon={<Megaphone aria-hidden="true" className="h-8 w-8" />}
            title="Henüz reklam veren okul yok"
            body="Anlaşma yaptığınız okulu “Yeni okul” ile ekleyin. Yayında okul olmadıkça bölüm, menü bağlantısı ve şeritler sitede görünmez."
            action={
              <Link href="/admin/ozel-okullar/yeni" className={adminButton({ variant: "primary" })}>
                <Plus aria-hidden="true" className="h-4 w-4" />
                Yeni okul
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-admin-line-soft">
            {schools.map(({ school, status }) => {
              const totals = totalsByKind(stats.filter((row) => row.private_school_id === school.id));
              const left = daysLeft(school, today);
              const ending = status === "live" && left <= 14;
              return (
                <li key={school.id} className="group relative flex flex-col gap-3 px-5 py-4 transition-colors duration-150 hover:bg-admin-ground lg:flex-row lg:items-center lg:gap-6">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/ozel-okullar/${school.id}/duzenle`}
                      className={cn("rounded text-sm font-semibold text-admin-ink after:absolute after:inset-0 after:content-['']", adminFocus)}
                    >
                      {school.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-admin-muted">
                      {school.district} · {formatDay(school.adStartsOn)} – {formatDay(school.adEndsOn)}
                      {!school.showInStrips && " · şeritte değil"}
                    </p>
                    {ending && (
                      <p className="mt-1 text-xs font-semibold text-amber-800">
                        {left === 0 ? "Reklam bugün bitiyor." : `Reklamın bitmesine ${left} gün var.`} Yenileme için okula ulaşın.
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
                    <Badge tone={TONES[status]}>{AD_STATUS_LABELS[status]}</Badge>
                    <span className="text-xs text-admin-muted tabular-nums" title="Son 30 gün, yaklaşık tekil günlük ziyaretçi">
                      <strong className="font-semibold text-admin-ink">{totals.page_view}</strong> sayfa ·{" "}
                      <strong className="font-semibold text-admin-ink">{clickTotal(totals)}</strong> iletişim
                    </span>
                    <Link href={`/admin/ozel-okullar/${school.id}/rapor`} className={cn(adminButton({ variant: "ghost", size: "sm" }), "relative z-10")}>
                      <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" />
                      Rapor
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-4 text-xs text-admin-muted">
        Sayılar son 30 günün toplamıdır; aynı ziyaretçi aynı gün bir kez sayılır, kişisel veri tutulmaz. Okula verilecek ayrıntılı rapor her okulun “Rapor” sayfasında.
      </p>
    </AdminPage>
  );
}
