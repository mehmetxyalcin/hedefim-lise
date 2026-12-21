-- MEB Rota Maarif'te konumu olmayan 4 okulun konumu (bkz. 024).
-- 21 Aralık 2026, MEB dışı kaynaklardan; her biri ikinci bir kaynakla
-- doğrulandı (OpenStreetMap ters adres sorgusu):
--   777032 İclal Ekenler Kız MTAL — OSM okul alanı "İclal Ekenler Mesleki ve
--          Teknik Anadolu Lisesi" (way 441762187), Kırklarsırtı Mah.
--   767195 Cumhuriyet AL — Google Haritalar kaydı (eski adı "Cumhuriyet MTAL",
--          telefonu 0324 613 58 65 bizdekiyle aynı); OSM'de Donuktaş Caddesi
--          üzerindeki okul alanı.
--   777004 Zübeyde Hanım ÖEUO III. Kademe — Google Haritalar kaydı, adres
--          "Ferahimşalvuz, 1606. Sk. No:21" bizdekiyle aynı.
--   752483 Yenice ÖEUO III. Kademe — Google Haritalar kaydı, Yenice,
--          Çiçekli Cd.; OSM'de Yenice yerleşimi.
-- Yalnız konumu boş satırları doldurur; elle girilmiş bir konumu ezmez.

BEGIN;

UPDATE public.schools AS s
SET latitude = v.lat, longitude = v.lng, updated_at = now()
FROM (VALUES
  ('777032', 36.939627, 34.874859),
  ('767195', 36.914777, 34.902476),
  ('777004', 36.929951, 34.927890),
  ('752483', 36.973025, 35.059518)
) AS v(code, lat, lng)
WHERE s.institution_code = v.code
  AND s.latitude IS NULL;

COMMIT;
