-- Güvenlik sağlamlaştırması (2026-12 denetimi), 1. aşama.
--
-- Uyum penceresi: bu migration kod yayından ÖNCE uygulanır ve canlıdaki eski
-- kodu bozmaz. Eski yollar (contact_messages'a doğrudan insert, submit_question)
-- yeni kod yayına çıkana kadar açık kalır; 023 onları kapatır.
--
-- 1. Depolama: school-images yazma/silme yalnız admin; iki bucket'a görsel türü
--    ve boyut sınırı. (Önce her giriş yapmış kullanıcı yazabiliyordu ve kayıt
--    açıktı.)
-- 2. Ziyaretçi formları (iletişim, soru-cevap) yalnız sunucunun bildiği bir
--    sırla çağrılabilen SECURITY DEFINER fonksiyonlardan geçer. Sır
--    private.app_secrets'ta durur (API'ye açık değil); değeri depoya yazılmaz,
--    migration dışında eklenir ve sunucuda FORM_RPC_SECRET ortam değişkenidir.
-- 3. contact_messages alanlarına uzunluk kısıtları.

BEGIN;

-- ─── 1. Depolama ────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "authenticated users can upload school images" ON storage.objects;
DROP POLICY IF EXISTS "authenticated users can update school images" ON storage.objects;
DROP POLICY IF EXISTS "authenticated users can delete school images" ON storage.objects;

CREATE POLICY admin_insert_school_images ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'school-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
  );

CREATE POLICY admin_update_school_images ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'school-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
  )
  WITH CHECK (
    bucket_id = 'school-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
  );

CREATE POLICY admin_delete_school_images ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'school-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
  );

-- Okul fotoğrafları tarayıcıda küçültülüp yükleniyor (1 MB sınırı korunur).
-- SVG yalnız site-assets'te (logo) ve oraya yalnız admin yazabilir.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id = 'school-images';

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'],
    file_size_limit = 5242880
WHERE id = 'site-assets';

-- ─── 2. Sunucu sırrı ────────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.app_secrets (
  name text PRIMARY KEY,
  value text NOT NULL CHECK (length(value) >= 32)
);
REVOKE ALL ON private.app_secrets FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.form_secret_ok(p_secret text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_secret IS NOT NULL AND EXISTS (
    SELECT 1 FROM private.app_secrets WHERE name = 'form_rpc' AND value = p_secret
  );
$$;
REVOKE ALL ON FUNCTION private.form_secret_ok(text) FROM PUBLIC, anon, authenticated;

-- ─── 3. İletişim mesajları ──────────────────────────────────────────────────

ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS client_hash text;

ALTER TABLE public.contact_messages
  ADD CONSTRAINT contact_messages_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  ADD CONSTRAINT contact_messages_email_check CHECK (length(email) <= 254),
  ADD CONSTRAINT contact_messages_phone_check CHECK (phone IS NULL OR length(phone) <= 30),
  ADD CONSTRAINT contact_messages_subject_check CHECK (length(btrim(subject)) BETWEEN 1 AND 100),
  ADD CONSTRAINT contact_messages_school_name_check CHECK (school_name_text IS NULL OR length(school_name_text) <= 200),
  ADD CONSTRAINT contact_messages_message_check CHECK (length(message) <= 5000),
  ADD CONSTRAINT contact_messages_status_check CHECK (status IN ('unread', 'read', 'archived', 'replied')),
  ADD CONSTRAINT contact_messages_client_hash_check CHECK (client_hash IS NULL OR length(client_hash) <= 128);

CREATE INDEX IF NOT EXISTS contact_messages_created_at_idx ON public.contact_messages (created_at DESC);

CREATE OR REPLACE FUNCTION public.submit_contact_message(
  p_secret text,
  p_name text,
  p_email text,
  p_subject text,
  p_message text,
  p_phone text DEFAULT NULL,
  p_school_id integer DEFAULT NULL,
  p_school_name_text text DEFAULT NULL,
  p_client_hash text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n text := btrim(coalesce(p_name, ''));
  e text := btrim(coalesce(p_email, ''));
  s text := btrim(coalesce(p_subject, ''));
  m text := btrim(coalesce(p_message, ''));
  ph text := nullif(btrim(coalesce(p_phone, '')), '');
  sn text := nullif(btrim(coalesce(p_school_name_text, '')), '');
  c text := nullif(btrim(coalesce(p_client_hash, '')), '');
BEGIN
  IF NOT private.form_secret_ok(p_secret) THEN
    RAISE EXCEPTION 'form:forbidden' USING ERRCODE = '42501';
  END IF;

  IF length(n) NOT BETWEEN 1 AND 100
     OR length(e) > 254 OR e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
     OR length(s) NOT BETWEEN 1 AND 100
     OR length(m) NOT BETWEEN 20 AND 5000
     OR (ph IS NOT NULL AND length(ph) > 30)
     OR (sn IS NOT NULL AND length(sn) > 200)
     OR (c IS NOT NULL AND length(c) > 128) THEN
    RAISE EXCEPTION 'contact:invalid' USING ERRCODE = '22023';
  END IF;

  IF p_school_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.schools WHERE id = p_school_id AND is_active
  ) THEN
    RAISE EXCEPTION 'contact:school' USING ERRCODE = '22023';
  END IF;

  IF c IS NOT NULL AND (
    SELECT count(*) FROM public.contact_messages
    WHERE client_hash = c AND created_at > now() - interval '1 hour'
  ) >= 5 THEN
    RAISE EXCEPTION 'contact:rate_limited' USING ERRCODE = 'P0001';
  END IF;
  IF (
    SELECT count(*) FROM public.contact_messages
    WHERE created_at > now() - interval '1 hour'
  ) >= 60 THEN
    RAISE EXCEPTION 'contact:busy' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.contact_messages
    (name, email, phone, subject, school_id, school_name_text, message, status, client_hash)
  VALUES (n, e, ph, s, p_school_id, sn, m, 'unread', c);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_contact_message(text, text, text, text, text, text, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_contact_message(text, text, text, text, text, text, integer, text, text) TO anon, authenticated;

-- ─── 4. Soru-cevap: sırla korunan gönderim ──────────────────────────────────
-- Gövde submit_question ile aynı; başına sır kontrolü eklenir. Eski fonksiyon
-- canlıdaki kod için 023'e kadar kalır.

CREATE OR REPLACE FUNCTION public.submit_visitor_question(
  p_secret text,
  p_question text,
  p_details text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_nickname text DEFAULT NULL,
  p_client_hash text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  q text := btrim(coalesce(p_question, ''));
  d text := nullif(btrim(coalesce(p_details, '')), '');
  n text := nullif(btrim(coalesce(p_nickname, '')), '');
  c text := nullif(btrim(coalesce(p_client_hash, '')), '');
  token text;
BEGIN
  IF NOT private.form_secret_ok(p_secret) THEN
    RAISE EXCEPTION 'form:forbidden' USING ERRCODE = '42501';
  END IF;

  IF length(q) < 10 OR length(q) > 300 THEN
    RAISE EXCEPTION 'qa:question_length' USING ERRCODE = '22023';
  END IF;
  IF d IS NOT NULL AND length(d) > 2000 THEN
    RAISE EXCEPTION 'qa:details_length' USING ERRCODE = '22023';
  END IF;
  IF n IS NOT NULL AND length(n) > 40 THEN
    RAISE EXCEPTION 'qa:nickname_length' USING ERRCODE = '22023';
  END IF;
  IF c IS NOT NULL AND length(c) > 128 THEN
    RAISE EXCEPTION 'qa:client_hash' USING ERRCODE = '22023';
  END IF;
  IF p_category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.faq_categories WHERE id = p_category_id AND is_published
  ) THEN
    p_category_id := NULL;
  END IF;

  IF c IS NOT NULL AND (
    SELECT count(*) FROM public.question_submissions
    WHERE client_hash = c AND created_at > now() - interval '1 hour'
  ) >= 3 THEN
    RAISE EXCEPTION 'qa:rate_limited' USING ERRCODE = 'P0001';
  END IF;
  IF (
    SELECT count(*) FROM public.question_submissions
    WHERE created_at > now() - interval '1 hour'
  ) >= 40 THEN
    RAISE EXCEPTION 'qa:busy' USING ERRCODE = 'P0001';
  END IF;

  token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.question_submissions (question, details, category_id, nickname, token_hash, client_hash)
  VALUES (q, d, p_category_id, n, encode(sha256(convert_to(token, 'UTF8')), 'hex'), c);

  RETURN token;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_visitor_question(text, text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_visitor_question(text, text, text, uuid, text, text) TO anon, authenticated;

COMMIT;
