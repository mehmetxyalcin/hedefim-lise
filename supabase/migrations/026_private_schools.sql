-- Özel okullar: ücretli tanıtım bölümü.
-- Tasarım: docs/superpowers/specs/2026-12-21-ozel-okullar-reklam-design.md
--
-- Devlet okullarından (public.schools) tamamen ayrı tablolar. Ziyaretçi yalnız
-- reklamı yayında olan okulu görür: is_published ve bugün (İstanbul) reklam
-- başlangıç ile bitiş günü arasında (bitiş günü dahil). Sözleşme notu ayrı,
-- yalnız adminin okuyabildiği tabloda; sayaçlar kişisel veri tutmaz ve yalnız
-- record_private_school_event ile (sunucu sırrı) yazılır.

BEGIN;

-- ─── Yayında mı? (uygulamadaki isLive ile aynı anlam) ───────────────────────

CREATE OR REPLACE FUNCTION public.private_school_is_live(p_published boolean, p_start date, p_end date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT coalesce(p_published, false)
     AND p_start <= (now() AT TIME ZONE 'Europe/Istanbul')::date
     AND p_end >= (now() AT TIME ZONE 'Europe/Istanbul')::date;
$$;

-- ─── Okullar ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.private_schools (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE
                   CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 80),
  name             text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 160),
  district         text NOT NULL CHECK (length(btrim(district)) BETWEEN 1 AND 60),
  address          text CHECK (address IS NULL OR length(address) <= 300),
  latitude         double precision,
  longitude        double precision,
  summary          text NOT NULL DEFAULT '' CHECK (length(summary) <= 220),
  description      text NOT NULL DEFAULT '' CHECK (length(description) <= 10000),
  programs         text[] NOT NULL DEFAULT '{}',
  cover_image_url  text CHECK (cover_image_url IS NULL OR length(cover_image_url) <= 500),
  logo_url         text CHECK (logo_url IS NULL OR length(logo_url) <= 500),
  video_url        text CHECK (video_url IS NULL OR length(video_url) <= 300),
  admission_note   text CHECK (admission_note IS NULL OR length(admission_note) <= 2000),
  scholarship_note text CHECK (scholarship_note IS NULL OR length(scholarship_note) <= 2000),
  tuition_note     text CHECK (tuition_note IS NULL OR length(tuition_note) <= 2000),
  facilities_note  text CHECK (facilities_note IS NULL OR length(facilities_note) <= 2000),
  languages        text[] NOT NULL DEFAULT '{}',
  has_transport    boolean,
  has_meals        boolean,
  has_boarding     boolean,
  phone            text CHECK (phone IS NULL OR phone ~ '^\+[0-9]{8,15}$'),
  whatsapp         text CHECK (whatsapp IS NULL OR whatsapp ~ '^\+[0-9]{8,15}$'),
  website          text CHECK (website IS NULL OR (website ~ '^https?://' AND length(website) <= 300)),
  email            text CHECK (email IS NULL OR (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND length(email) <= 254)),
  instagram        text CHECK (instagram IS NULL OR instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  is_published     boolean NOT NULL DEFAULT false,
  ad_starts_on     date NOT NULL,
  ad_ends_on       date NOT NULL,
  show_in_strips   boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT private_schools_ad_dates CHECK (ad_ends_on >= ad_starts_on),
  CONSTRAINT private_schools_coordinates_pair CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT private_schools_coordinates_in_turkey
    CHECK (latitude IS NULL OR (latitude BETWEEN 35.8 AND 42.2 AND longitude BETWEEN 25.6 AND 44.9))
);

CREATE INDEX IF NOT EXISTS private_schools_ad_window_idx
  ON public.private_schools (ad_starts_on, ad_ends_on) WHERE is_published;

ALTER TABLE public.private_schools ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_live_private_schools" ON public.private_schools;
DROP POLICY IF EXISTS "admin_all_private_schools" ON public.private_schools;

CREATE POLICY "public_read_live_private_schools"
  ON public.private_schools FOR SELECT
  USING (public.private_school_is_live(is_published, ad_starts_on, ad_ends_on));

CREATE POLICY "admin_all_private_schools"
  ON public.private_schools FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'));

-- ─── Fotoğraflar ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.private_school_photos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  private_school_id uuid NOT NULL REFERENCES public.private_schools(id) ON DELETE CASCADE,
  image_url         text NOT NULL CHECK (length(image_url) <= 500),
  alt_text          text CHECK (alt_text IS NULL OR length(alt_text) <= 200),
  sort_order        integer NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS private_school_photos_school_idx
  ON public.private_school_photos (private_school_id, sort_order);

ALTER TABLE public.private_school_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_live_private_school_photos" ON public.private_school_photos;
DROP POLICY IF EXISTS "admin_all_private_school_photos" ON public.private_school_photos;

-- Alt sorgu private_schools RLS'sinden geçer: okul yayında değilse fotoğraf da görünmez.
CREATE POLICY "public_read_live_private_school_photos"
  ON public.private_school_photos FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.private_schools s WHERE s.id = private_school_id));

CREATE POLICY "admin_all_private_school_photos"
  ON public.private_school_photos FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'));

-- ─── Sözleşme notu (yalnız admin) ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.private_school_contracts (
  private_school_id uuid PRIMARY KEY REFERENCES public.private_schools(id) ON DELETE CASCADE,
  internal_note     text NOT NULL DEFAULT '' CHECK (length(internal_note) <= 5000),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.private_school_contracts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_school_contracts FROM anon;

DROP POLICY IF EXISTS "admin_all_private_school_contracts" ON public.private_school_contracts;
CREATE POLICY "admin_all_private_school_contracts"
  ON public.private_school_contracts FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'));

-- ─── Günlük sayaçlar (kişisel veri yok) ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.private_school_daily_stats (
  private_school_id uuid NOT NULL REFERENCES public.private_schools(id) ON DELETE CASCADE,
  day               date NOT NULL,
  kind              text NOT NULL CHECK (kind IN (
                      'strip_impression', 'list_impression', 'page_view',
                      'click_phone', 'click_whatsapp', 'click_website',
                      'click_directions', 'click_email', 'click_instagram')),
  count             integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (private_school_id, day, kind)
);

ALTER TABLE public.private_school_daily_stats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.private_school_daily_stats FROM anon;

DROP POLICY IF EXISTS "admin_read_private_school_stats" ON public.private_school_daily_stats;
CREATE POLICY "admin_read_private_school_stats"
  ON public.private_school_daily_stats FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin'));

-- Tekilleştirme: aynı istemci özeti (günlük tuzlu, IP saklanmaz) aynı okul ve
-- olay için günde bir kez sayılır. Önceki günlerin satırları her çağrıda silinir.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.private_school_event_seen (
  client_hash       text NOT NULL,
  day               date NOT NULL,
  private_school_id uuid NOT NULL,
  kind              text NOT NULL,
  PRIMARY KEY (client_hash, day, private_school_id, kind)
);
CREATE INDEX IF NOT EXISTS private_school_event_seen_day_idx ON private.private_school_event_seen (day);
REVOKE ALL ON private.private_school_event_seen FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_private_school_event(
  p_secret text,
  p_school_id uuid,
  p_kind text,
  p_client_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c text := nullif(btrim(coalesce(p_client_hash, '')), '');
  today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
  inserted integer;
BEGIN
  IF NOT private.form_secret_ok(p_secret) THEN
    RAISE EXCEPTION 'form:forbidden' USING ERRCODE = '42501';
  END IF;
  IF c IS NULL OR length(c) > 128 THEN
    RAISE EXCEPTION 'ps:invalid' USING ERRCODE = '22023';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN (
    'strip_impression', 'list_impression', 'page_view',
    'click_phone', 'click_whatsapp', 'click_website',
    'click_directions', 'click_email', 'click_instagram') THEN
    RAISE EXCEPTION 'ps:invalid' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.private_schools s
    WHERE s.id = p_school_id AND public.private_school_is_live(s.is_published, s.ad_starts_on, s.ad_ends_on)
  ) THEN
    RAISE EXCEPTION 'ps:invalid' USING ERRCODE = '22023';
  END IF;

  DELETE FROM private.private_school_event_seen WHERE day < today;

  INSERT INTO private.private_school_event_seen (client_hash, day, private_school_id, kind)
  VALUES (c, today, p_school_id, p_kind)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 0 THEN
    RETURN false;
  END IF;

  INSERT INTO public.private_school_daily_stats (private_school_id, day, kind, count)
  VALUES (p_school_id, today, p_kind, 1)
  ON CONFLICT (private_school_id, day, kind)
  DO UPDATE SET count = public.private_school_daily_stats.count + 1;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.record_private_school_event(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_private_school_event(text, uuid, text, text) TO anon, authenticated;

-- ─── Menü ───────────────────────────────────────────────────────────────────
-- Görünür eklenir; yayında okul yokken bağlantıyı kod gizler (Navbar).
-- Eski kod bu kuralı bilmediği için bu migration kodla aynı yayında uygulanmalı.

INSERT INTO public.navigation_items (label, href, order_index, is_visible)
SELECT 'Özel Okullar', '/ozel-okullar', coalesce(max(order_index), 0) + 1, true
FROM public.navigation_items
HAVING NOT EXISTS (SELECT 1 FROM public.navigation_items WHERE href = '/ozel-okullar');

COMMIT;
