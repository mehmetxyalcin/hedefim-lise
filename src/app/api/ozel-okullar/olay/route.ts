import { recordPrivateSchoolEvent } from "@/lib/private-school-events";

// Sayaç olayı (gösterim, sayfa, tıklama). Yanıt her durumda 204: istemciye
// neden sayılmadığı söylenmez. Kişisel veri saklanmaz; ayrıntılar
// lib/private-school-events.ts içinde.
export async function POST(request: Request) {
  await recordPrivateSchoolEvent(request);
  return new Response(null, { status: 204 });
}
