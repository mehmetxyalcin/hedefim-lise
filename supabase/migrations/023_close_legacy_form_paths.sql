-- Güvenlik sağlamlaştırması, 2. aşama: yalnız 022'yi kullanan kod canlıya
-- çıktıktan SONRA uygulanır. Ziyaretçi formlarının eski, sırsız yollarını
-- kapatır: contact_messages'a doğrudan insert ve submit_question.

BEGIN;

DROP POLICY IF EXISTS public_insert ON public.contact_messages;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.contact_messages FROM anon;

DROP FUNCTION IF EXISTS public.submit_question(text, text, uuid, text, text);

COMMIT;
