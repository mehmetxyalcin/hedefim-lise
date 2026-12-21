// Okul konumu: geçerlilik kuralı tek yerde. Okul sayfası, admin formu ve
// doğrulama aynı kutuyu kullanır; veritabanındaki
// schools_coordinates_in_turkey kısıtıyla aynı sınırlar.

export type SchoolCoordinates = { latitude: number; longitude: number };

// Türkiye'nin kaba sınır kutusu: ters yazılmış ya da boş (0,0) koordinatı eler.
const TR_BOUNDS = { minLat: 35.8, maxLat: 42.2, minLng: 25.6, maxLng: 44.9 };

/** Enlem/boylamı yalnız ikisi birlikte geçerliyse ve Türkiye içindeyse döner. */
export function schoolCoordinates(lat: unknown, lng: unknown): SchoolCoordinates | null {
  if (lat == null || lng == null || lat === "" || lng === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < TR_BOUNDS.minLat || latitude > TR_BOUNDS.maxLat) return null;
  if (longitude < TR_BOUNDS.minLng || longitude > TR_BOUNDS.maxLng) return null;
  return { latitude, longitude };
}

// "36.808095, 34.640089" (Google Haritalar kopyası) ya da ondalık virgüllü
// "36,808095 34,640089". Virgüllü ondalıkta çiftin ayracı virgül olamaz;
// "36,8,34,6" belirsizdir ve reddedilir.
const DOT_PAIR = /^(\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(\d{1,3}(?:\.\d+)?)$/;
const COMMA_PAIR = /^(\d{1,3}(?:,\d+)?)\s*[;\s]\s*(\d{1,3}(?:,\d+)?)$/;

export const COORDINATE_INPUT_ERROR =
  "Konum, Türkiye içinde bir “enlem, boylam” çifti olmalıdır (ör. 36.808095, 34.640089). Enlem önce yazılır.";

/** Admin konum alanı. Boş metin konumu siler. */
export function parseCoordinateInput(
  raw: string,
): { coordinates: SchoolCoordinates | null } | { error: string } {
  const value = raw.trim();
  if (!value) return { coordinates: null };
  const dot = DOT_PAIR.exec(value);
  const comma = dot ? null : COMMA_PAIR.exec(value);
  const pair = dot ?? (comma && [comma[0], comma[1].replace(",", "."), comma[2].replace(",", ".")]);
  const coordinates = pair ? schoolCoordinates(pair[1], pair[2]) : null;
  return coordinates ? { coordinates } : { error: COORDINATE_INPUT_ERROR };
}

export function formatCoordinateInput(coordinates: SchoolCoordinates | null | undefined): string {
  return coordinates ? `${coordinates.latitude}, ${coordinates.longitude}` : "";
}
