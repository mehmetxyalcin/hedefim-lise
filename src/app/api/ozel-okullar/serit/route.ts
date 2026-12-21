import { getLivePrivateSchools } from "@/lib/private-schools-data";
import { toCard } from "@/types/privateSchool";

// Ana sayfa ve /okullar şeridi veriyi buradan alır. Ana sayfa 24 saat
// önbellekte kaldığı için şerit sayfaya gömülmez: başlangıç günü gelen ücretli
// reklam en geç bir dakikada görünür, bitince kaybolur.
export async function GET() {
  const schools = (await getLivePrivateSchools()).filter((school) => school.showInStrips).map(toCard);
  return Response.json(
    { schools },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=60" } },
  );
}
