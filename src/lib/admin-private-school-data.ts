import type { requireAdmin } from "@/lib/admin-auth";
import { mapPrivateSchool, PRIVATE_SCHOOL_SELECT, type PrivateSchool, type PrivateSchoolRow } from "@/types/privateSchool";
import type { StatRow } from "@/lib/admin-private-schools";

type AdminClient = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadAdminPrivateSchool(
  supabase: AdminClient,
  id: string,
): Promise<{ school: PrivateSchool; internalNote: string } | null> {
  if (!UUID.test(id)) return null;
  const [{ data }, { data: contract }] = await Promise.all([
    supabase.from("private_schools").select(PRIVATE_SCHOOL_SELECT).eq("id", id).maybeSingle(),
    supabase.from("private_school_contracts").select("internal_note").eq("private_school_id", id).maybeSingle(),
  ]);
  if (!data) return null;
  return { school: mapPrivateSchool(data as PrivateSchoolRow), internalNote: contract?.internal_note ?? "" };
}

export async function loadStats(supabase: AdminClient, from: string, to: string, id?: string): Promise<StatRow[]> {
  let query = supabase
    .from("private_school_daily_stats")
    .select("private_school_id, day, kind, count")
    .gte("day", from)
    .lte("day", to);
  if (id) query = query.eq("private_school_id", id);
  const { data } = await query.limit(10000);
  return (data ?? []) as StatRow[];
}
