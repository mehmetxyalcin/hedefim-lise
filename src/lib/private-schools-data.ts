import { unstable_cache } from "next/cache";
import { createStaticClient } from "@/lib/supabase/static";
import { istanbulToday, isLive } from "@/lib/private-schools";
import { mapPrivateSchool, PRIVATE_SCHOOL_SELECT, type PrivateSchool, type PrivateSchoolRow } from "@/types/privateSchool";

export const PRIVATE_SCHOOLS_TAG = "private-schools";

// Ziyaretçi tarafı: reklamı bugün yayında olan özel okullar. RLS aynı koşulu
// veritabanında uygular; burada tekrar süzmek önbellekte bekleyen kaydın bitiş
// gününü geçince görünmemesini sağlar. Tablo yoksa (migration uygulanmadan)
// bölüm boş açılır, sayfa düşmez.
const loadLivePrivateSchools = unstable_cache(
  async (): Promise<PrivateSchool[]> => {
    try {
      const supabase = createStaticClient();
      const { data, error } = await supabase
        .from("private_schools")
        .select(PRIVATE_SCHOOL_SELECT)
        .eq("is_published", true)
        .order("name");
      if (error) {
        console.error("Özel okullar yüklenemedi:", error.message);
        return [];
      }
      return ((data ?? []) as PrivateSchoolRow[]).map(mapPrivateSchool);
    } catch (error) {
      console.error("Özel okullar yüklenemedi:", error instanceof Error ? error.message : error);
      return [];
    }
  },
  ["live-private-schools"],
  // Başlangıç günü gelen reklam en geç bu süre sonunda görünür.
  { tags: [PRIVATE_SCHOOLS_TAG], revalidate: 60 },
);

export async function getLivePrivateSchools(): Promise<PrivateSchool[]> {
  const today = istanbulToday();
  return (await loadLivePrivateSchools()).filter((school) => isLive(school, today));
}

export async function getLivePrivateSchool(slug: string): Promise<PrivateSchool | null> {
  return (await getLivePrivateSchools()).find((school) => school.slug === slug) ?? null;
}

export async function hasLivePrivateSchools(): Promise<boolean> {
  return (await getLivePrivateSchools()).length > 0;
}
