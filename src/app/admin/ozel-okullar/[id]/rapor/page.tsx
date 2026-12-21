import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminPage } from "@/components/admin/ui/AdminPage";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { adminButton } from "@/components/admin/ui/Button";
import { adminCard, adminInput, adminLabel } from "@/components/admin/ui/styles";
import { cn } from "@/lib/cn";
import { EVENT_KINDS, EVENT_LABELS, istanbulToday } from "@/lib/private-schools";
import { CLICK_KINDS, clickTotal, dailyTable, totalsByKind } from "@/lib/admin-private-schools";
import { loadAdminPrivateSchool, loadStats } from "@/lib/admin-private-school-data";
import { reportRange } from "@/lib/report-range";
import { PrintButton } from "@/components/admin/private-schools/PrintButton";

export const metadata: Metadata = {
  title: "Tanıtım raporu | Yönetim",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ baslangic?: string; bitis?: string }>;
};

const nf = new Intl.NumberFormat("tr-TR");
const formatDay = (day: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

export default async function AdminPrivateSchoolReportPage({ params, searchParams }: PageProps) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const loaded = await loadAdminPrivateSchool(supabase, id);
  if (!loaded) notFound();
  const { school } = loaded;

  const { from, to } = reportRange(query, school, istanbulToday());
  const rows = await loadStats(supabase, from, to, school.id);
  const totals = totalsByKind(rows);
  const days = dailyTable(rows, from, to);
  const exposure = totals.strip_impression + totals.list_impression;

  const headline = [
    { label: "Şerit ve listede görüldü", value: exposure },
    { label: "Okul sayfası açıldı", value: totals.page_view },
    { label: "İletişime geçti (tıklama)", value: clickTotal(totals) },
  ];

  return (
    <AdminPage width="form">
      <PageHeader
        trail={[
          { label: "Özel okullar", href: "/admin/ozel-okullar" },
          { label: school.name, href: `/admin/ozel-okullar/${school.id}/duzenle` },
        ]}
        title="Tanıtım raporu"
        description={`${school.name} · ${formatDay(from)} – ${formatDay(to)}`}
        actions={
          <>
            <a href={`/admin/ozel-okullar/${school.id}/rapor/csv?baslangic=${from}&bitis=${to}`} className={adminButton({ variant: "ghost" })}>
              <Download aria-hidden="true" className="h-4 w-4" />
              CSV indir
            </a>
            <PrintButton />
          </>
        }
      />

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 print:hidden">
        <label>
          <span className={adminLabel}>Başlangıç</span>
          <input type="date" name="baslangic" defaultValue={from} className={adminInput} />
        </label>
        <label>
          <span className={adminLabel}>Bitiş</span>
          <input type="date" name="bitis" defaultValue={to} className={adminInput} />
        </label>
        <button type="submit" className={adminButton()}>
          Uygula
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-3">
        {headline.map((item) => (
          <div key={item.label} className={cn(adminCard, "p-5")}>
            <p className="text-[13px] font-semibold text-admin-muted">{item.label}</p>
            <p className="mt-2 text-3xl font-bold text-admin-ink tabular-nums">{nf.format(item.value)}</p>
          </div>
        ))}
      </div>

      <section className={cn(adminCard, "mt-6 p-5")}>
        <h2 className="text-[15px] font-bold text-admin-ink">İletişim tıklamaları</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
          {CLICK_KINDS.map((kind) => (
            <div key={kind} className="flex items-baseline justify-between gap-3 border-b border-admin-line-soft py-1.5">
              <dt className="text-sm text-admin-body">{EVENT_LABELS[kind]}</dt>
              <dd className="font-semibold text-admin-ink tabular-nums">{nf.format(totals[kind])}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={cn(adminCard, "mt-6 overflow-x-auto")}>
        <table className="w-full min-w-[720px] text-sm">
          <caption className="px-5 pt-5 pb-3 text-left text-[15px] font-bold text-admin-ink">Günlük döküm</caption>
          <thead>
            <tr className="border-y border-admin-line bg-admin-ground text-left text-xs text-admin-muted">
              <th scope="col" className="px-5 py-2 font-semibold">Gün</th>
              {EVENT_KINDS.map((kind) => (
                <th key={kind} scope="col" className="px-2 py-2 text-right font-semibold">
                  {EVENT_LABELS[kind]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-admin-line-soft">
            {[...days].reverse().map((row) => (
              <tr key={row.day}>
                <th scope="row" className="px-5 py-1.5 text-left font-medium text-admin-body tabular-nums">
                  {row.day}
                </th>
                {EVENT_KINDS.map((kind) => (
                  <td key={kind} className={cn("px-2 py-1.5 text-right tabular-nums", row.counts[kind] ? "text-admin-ink" : "text-admin-faint")}>
                    {row.counts[kind]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="mt-4 text-xs leading-relaxed text-admin-muted">
        Sayılar yaklaşıktır: aynı ziyaretçi aynı okul ve olay için günde bir kez sayılır; arama motorları ve botlar sayılmaz. Ziyaretçiden kişisel veri
        toplanmaz, IP adresi saklanmaz. Hedefim Lise · hedefimlise.com
      </p>
    </AdminPage>
  );
}
