import { requireAdmin } from "@/lib/admin-auth";
import { EVENT_LABELS, istanbulToday } from "@/lib/private-schools";
import { dailyTable, statsCsv } from "@/lib/admin-private-schools";
import { loadAdminPrivateSchool, loadStats } from "@/lib/admin-private-school-data";
import { reportRange } from "@/lib/report-range";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const loaded = await loadAdminPrivateSchool(supabase, id);
  if (!loaded) return new Response("Bulunamadı", { status: 404 });

  const url = new URL(request.url);
  const { from, to } = reportRange(
    { baslangic: url.searchParams.get("baslangic") ?? undefined, bitis: url.searchParams.get("bitis") ?? undefined },
    loaded.school,
    istanbulToday(),
  );
  const rows = await loadStats(supabase, from, to, loaded.school.id);
  const csv = statsCsv(loaded.school.name, dailyTable(rows, from, to), EVENT_LABELS);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tanitim-raporu-${loaded.school.slug}-${from}-${to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
