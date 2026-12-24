# Özel okullar (ücretli tanıtım) — tasarım

Tarih: 21 Aralık 2026. Durum: taslak, kullanıcı onayı bekliyor.

## Niyet

Kullanıcı Mersin'deki özel liseleri siteye eklemek istiyor. Amaç gelir: özel okullardan tanıtım (reklam) ücreti almak. Özel okullar devlet liselerinden **ayrı** tutulacak.

Sitenin bugünkü değeri tarafsız, doğru, yerel veri (PRODUCT.md ilke 1 ve 4). Ziyaretçilerin bir kısmı 8. sınıf öğrencisi, yani reşit değil. Bu yüzden tasarımın ana sorusu şu: reklam satılacak ama devlet okulu rehberinin güvenilirliği zarar görmeyecek. Her karar bu dengeye göre verildi.

## Hedefler

- Ücret ödeyen özel okullara kendi tanıtım sayfası, okul listesi içinde yer ve etiketli şeritlerde görünürlük sağlamak.
- Reklamveren okula, yenileme konuşmasında gösterilecek dürüst sayılar vermek: gösterim, sayfa ziyareti, iletişim tıklaması.
- Yönetimi tek kişinin (admin) panelden, kod değişikliği olmadan yapabilmesi: okul ekleme, süre, şerit anahtarı.

## Hedef olmayanlar (bu iş kapsamında yok)

- Veli bilgi talebi formu (lead toplama). Hukuki konu netleşince ayrı bir iş olacak (aşağıda "Sonraya kalanlar").
- Okulların kendi hesabıyla giriş yapıp içerik girmesi.
- Online ödeme, faturalama ve sözleşme yönetimi. Bunlar site dışında yürür.
- Reklam vermeyen özel okulları listelemek (kullanıcı kararı: **sadece reklam verenler**).

## Anti-hedefler (çalışsa bile başarısızlık sayılır)

- Bir özel okulun devlet okulu sonuçlarına, filtrelerine, puan ölçeğine, istatistiklerine, tercih listesine ya da devlet okulu detay sayfasına girmesi.
- Ücretli içeriğin "Reklam" etiketi olmadan görünmesi ya da bağımsız bir değerlendirme gibi okunması: "en iyi", "önerilen", "Hedefim Lise seçimi", puan, yıldız ve benzeri.
- Ödeme miktarına göre gizli sıralama.
- Ziyaretçiden kişisel veri toplanması (ad, telefon, ham IP, kalıcı kimlik).
- Süresi biten reklamın sitede kalmaya devam etmesi.

## Kısıtlar

- Next.js 16 (App Router) + Supabase (canlı proje `wwlvznjoyrbiddbvqdeb`). Hostinger'da `next start`, derleme `next build --webpack`. `main`'e push canlıya çıkış demek.
- Kod yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili belgeler okunmalı (AGENTS.md).
- Genel sayfalar oturumsuz istemciyi kullanır (`createVisitorClient` / `createStaticClient`). Cookie'li istemci genel sayfalarda kullanılmaz (bkz. `lib/supabase/visitor.ts` açıklaması).
- Ziyaretçinin veritabanına yazdığı her şey SECURITY DEFINER fonksiyon + `FORM_RPC_SECRET` sunucu sırrı + `visitorClientHash` (IP saklanmaz, günlük tuzlu özet) düzeninden geçer. Bkz. `lib/visitor-forms.ts`, `021_qa_center.sql`.
- Kullanıcıya görünen bütün metinler Türkçe. Kod, commit ve tablo/kolon adları İngilizce.
- Kurumsal bağlılık kuralı (PRODUCT.md): RAM/MEB adı ya da iletişim bilgisi kullanılmaz.
- **Hukuki risk (kod dışı, kullanıcıya bildirildi):** Kullanıcı MEB'e bağlı bir RAM'de çalışıyor. MEB'in denetlediği özel okullardan ücret almak 657 sayılı DMK md. 28 (ticaret yasağı) ve çıkar çatışması açısından sorun çıkarabilir; faturayı kimin keseceği de belirsiz. Kullanıcıya canlıya almadan önce avukata danışması önerildi. Bu tasarım yazılımı kapsar ve konunun çözülmüş olduğunu varsaymaz.

## Yaklaşımlar

1. **Ayrı tablolar + sitenin kendi sayaçları (SEÇİLDİ).** Özel okullar, fotoğrafları ve günlük sayaçlar ayrı tablolarda durur; `schools` tablosuna dokunulmaz. Sayaçlar kişisel veri içermez ve tek bir SECURITY DEFINER fonksiyonla yazılır. Bedeli daha fazla iş: tablolar, RLS, migration ve testler. Seçilme nedeni: ayrım veritabanı seviyesinde garanti altında olur, sayılar panelde ve reklam engelleyicilerden bağımsız olarak görünür.
2. **Ayrı tablolar + sayaçlar Google Analytics'te.** Daha az kod gerekir. Ama reklam engelleyiciler sayıları eksiltir (okula para karşılığı gösterilen rakamlar bunlar) ve rapor panelde olmaz. Elendi. Not: GA zaten her sayfada yüklü (`src/app/layout.tsx`), yani bu sayfaların ziyaretleri de Google'a gidecek. Bu tasarım GA'yı değiştirmez, tıklama olaylarını da GA'ya ayrıca göndermez.
3. **`schools` tablosuna "özel" işareti.** Mevcut her sorguya hariç tutma koşulu eklemeyi gerektirir; tek bir unutma reklamı devlet okulu sonuçlarına sızdırır. Alanlar da farklı (puan yok; ücret ve burs var). "Ayrı tut" kararına ters, elendi.
   - Üçüncü taraf reklam sunucusu (Google Ad Manager vb.) baştan elendi: çerez onayı gerektirir, çocuk ziyaretçiler açısından sorunlu, görünüm üzerinde kontrol kalmaz.

## Kullanıcının verdiği kararlar

1. Bölümde **sadece reklam veren** özel okullar görünür.
2. Ayrı bölümün dışında, ana sayfada ve `/okullar` listesinin altında **"Reklam" etiketli birer şerit** olur. Devlet okulu detay sayfalarında ve puan sonuçlarının arasında özel okul **hiç** görünmez.
3. Veli okula **iletişim düğmeleriyle** ulaşır (Ara, WhatsApp, Web sitesi, Yol tarifi). Bilgi formu sonraya kalır.
4. Okul sayfasının içeriği, liste sayfası, panel bölümü, içeriği admin'in girmesi ve verinin ayrı tablolarda tutulması önerildiği gibi kabul edildi.
5. Uygulama yolu: Yaklaşım 1.

## Tasarım

### Görünürlük kuralı (tek yerde)

Bir özel okul ancak şu koşulların hepsi sağlanırsa **yayında** sayılır:

- `is_published = true`,
- `ad_starts_on <= bugün <= ad_ends_on` (İstanbul saatine göre takvim günü, bitiş günü dahil).

"Bugün" İstanbul saatiyle hesaplanır. Kural saf bir fonksiyonda (`lib/private-schools.ts`, ör. `isLive(school, now)`) ve RLS politikasında aynı anlamla yazılır. Ziyaretçi yayında olmayan satırı veritabanından hiç okuyamaz. Pasif devlet okullarındaki gibi sadece sorgu filtresine güvenilmez (HANDOFF §7).

- Yayında hiç okul yoksa: menü bağlantısı görünmez, `/ozel-okullar` sayfası `notFound()` döner, iki şerit de çizilmez.
- Süresi bitmiş ya da yayından alınmış okulun sayfası `notFound()` döner ve sitemap'ten çıkar. Kayıt silinmez; panelde "Süresi doldu" olarak görünür.

### Veri modeli (yeni migration, ör. `026_private_schools.sql`)

`private_schools`:

- Kimlik: `id` uuid, `slug` (benzersiz, `/ozel-okullar/{slug}`), `name`, `district` (mevcut `data/districts.ts` listesinden), `address`, `latitude`/`longitude` (024'teki kısıtlarla aynı mantık: ikisi birlikte, Türkiye kutusu).
- Tanıtım: `summary` (kart için kısa metin, üst sınırlı), `description` (güvenli Markdown alt kümesi, `lib/blog-markdown.ts`), `programs` text[] (ör. "Anadolu Lisesi", "Fen Lisesi"), `cover_image_url`, `logo_url`, `video_url` (yalnız YouTube; kimlik ayrıştırılıp `youtube-nocookie.com` ile gömülür).
- Kayıt ve burs: `admission_note` (kayıt dönemi, burs sınavı tarihi ve koşulları; serbest metin), `scholarship_note`.
- Ücret: `tuition_note` (serbest metin, isteğe bağlı). Boşsa bölüm görünmez. Sayısal alan kullanılmaz; okullar ücreti farklı biçimlerde (aralık, KDV dahil/hariç, indirimli) beyan ediyor.
- Olanaklar: `languages` text[], `has_transport`, `has_meals`, `has_boarding` (boolean, null = belirtilmedi), `facilities_note`.
- İletişim: `phone`, `whatsapp` (E.164'e normalize), `website` (yalnız http/https), `email`, `instagram`.
- Reklam: `is_published`, `ad_starts_on` date, `ad_ends_on` date (`ad_ends_on >= ad_starts_on` kısıtı), `show_in_strips` boolean, `internal_note` (sözleşme, tutar; **asla** ziyaretçiye gönderilmez).
- `created_at`, `updated_at`.

`private_school_photos`: `id`, `private_school_id` (FK, ON DELETE CASCADE), `image_url`, `alt_text`, `sort_order`. En fazla 10 fotoğraf (uygulama kuralı).

`private_school_daily_stats`: `private_school_id`, `day` date, `kind` (`strip_impression` | `list_impression` | `page_view` | `click_phone` | `click_whatsapp` | `click_website` | `click_directions` | `click_email` | `click_instagram`), `count` int. E-posta ve Instagram, dört ana düğmenin altında ikincil bağlantı olarak (doluysa) gösterilir ve sayılır. `list_impression` = kartın `/ozel-okullar` listesinde görünmesi. *(Claude'un kararı, inceleme sonrası.)* Birincil anahtar `(private_school_id, day, kind)`. Kişisel veri yok.

Ziyaretçi okumasının ayrı bir görünüm ya da sütun listesiyle yapılması gerekir; amaç `internal_note`'un ziyaretçiye hiç ulaşmaması. RLS sütun bazında süzmediği için `internal_note` ayrı, sadece adminin okuyabildiği bir tabloda (`private_school_contracts`) ya da ziyaretçi rolünden sütun yetkisi kaldırılarak tutulur. Seçim builder'a ait; şart, ziyaretçinin bu notu okuyamadığının bir testle kanıtlanması.

RLS:

- Ziyaretçi: `private_schools` ve fotoğraflarda yalnız yayındaki satırları okur. Sayaç tablosunu hiç okuyamaz, hiç yazamaz.
- Admin (`profiles` rolü, mevcut politikalardaki gibi): her şeyi okur ve yazar.

Depolama: fotoğraflar mevcut `school-images` deposunda `private/` önekiyle ya da yeni bir depoda tutulur. Tarayıcıda küçültme (`lib/shrink-image.ts`) ve 1 MB sınırı aynen geçerli.

### Sayaçlar

- Sayaç olayları istemciden bir uç noktaya gider: `navigator.sendBeacon` ile bir route handler ya da server action. Sunucu `FORM_RPC_SECRET` ile `record_private_school_event(school_id, kind, client_hash)` fonksiyonunu çağırır.
- Fonksiyon olayı kabul etmeden önce okulun yayında olduğunu ve `kind` değerinin geçerli olduğunu doğrular, sonra `count`'u UPSERT ile artırır.
- **Şişirmeye karşı:** Aynı istemci özeti (günlük tuzlu, IP saklanmaz) aynı okul ve olay türü için günde en fazla bir kez sayılır. Bunun için kısa ömürlü bir tekilleştirme tablosu kullanılır (`client_hash`, `day`, okul, tür) ve önceki günlerin satırları her çağrıda ya da günlük olarak silinir. Ek olarak istemci aynı oturumda tekrar göndermez (`sessionStorage`), bilinen bot user-agent'ları sayılmaz.
- `strip_impression`: kart ekranın en az yarısı görünür hâle gelince bir kez (IntersectionObserver).
- Panelde sayılar "yaklaşık, tekil günlük ziyaretçi" diye etiketlenir. Okula verilen rapor bu sayıdır; "kesin" denmez.

### Ziyaretçi yüzeyleri

**Menü.** Yeni bağlantı "Özel Okullar" (`/ozel-okullar`). Menü öğeleri `navigation_items` tablosunda tutuluyor (site ayarları). `getNavigationItems()` yalnız `is_visible = true` satırları döndürdüğü için öğe migration ile **görünür** (`is_visible = true`) eklenir. Bağlantıyı gizleyen şey kod kuralıdır: yayında okul yoksa Navbar/MobileMenu bu öğeyi çizmez. Admin'in elle açması gerekmez. Admin menüden bilerek gizlerse gizli kalır. *(Claude'un kararı, inceleme sonrası.)*

**`/ozel-okullar` liste sayfası.**

- Başta kısa ve açık bir reklam açıklaması: "Bu bölümdeki okullar Hedefim Lise'de tanıtım için ücret ödemektedir. Bilgiler okulların kendi beyanıdır; kayıt öncesinde okulla doğrulayın."
- Okul kartları: kapak, ad, ilçe, programlar, kısa metin, "Reklam" etiketi.
- Sadece ilçe filtresi.
- Sıralama **dönüşümlü**: sunucu tüm yayındaki okulları gönderir, istemci her ziyarette karıştırır (sayfa önbelleğe alınabilsin diye). Bu sıranın ödemeye göre olmadığı açıklamada da yazar.

**`/ozel-okullar/[slug]` okul sayfası.** Sırasıyla: "Reklam" etiketi + ad + ilçe; kapak ve galeri (varsa video); iletişim düğmeleri (Ara `tel:`, WhatsApp `wa.me`, Web sitesi `rel="sponsored noopener"`, Yol tarifi mevcut `directionLinks()` ile); Okul hakkında; Programlar; Kayıt ve burs; Öğrenim ücreti (yalnız doluysa); Olanaklar; Konum (mevcut `SchoolMap` bileşeni); dipnot "Bu sayfa ücretli tanıtımdır; bilgiler okulun beyanıdır."

- Yüzdelik, OBP ve "Tercihlerime ekle" **yok**.
- Boş alanlar başlığıyla birlikte gizlenir; "Belirtilmedi" yazılmaz.
- Okul sayfasından dışarı giden bütün bağlantılar `rel="sponsored"` taşır.
- JSON-LD: `School` (ya da `EducationalOrganization`) ad, adres, telefon ve URL ile. Puan ya da değerlendirme (`AggregateRating`) **yok**.

**Şeritler.**

- Ana sayfa (`(site)/page.tsx`, ISR 24 saat): mevcut bölümlerin altında, alt bilgiden önce. `/okullar`: sayfalama ve sonuç listesinin **altında**, sonuçların arasında değil.
- Şerit başlığında "Reklam · Özel okullar" etiketi ve "Tümünü gör → /ozel-okullar" bağlantısı.
- `show_in_strips = true` olan yayındaki okullardan en fazla 4 tanesi gösterilir, istemcide karıştırılır.
- **Şerit tarayıcıda yüklenir.** Ana sayfa 24 saat önbellekte kalıyor. Şerit sayfa HTML'ine gömülseydi, başlangıç tarihi admin kaydı olmadan gelen bir reklam ana sayfada 24 saate kadar geç görünebilirdi ve bunlar ücretli günler. Bu yüzden şerit küçük bir istemci bileşenidir; veriyi kısa önbellekli (ör. 60 sn, etiket `private-schools`) bir okuma uç noktasından alır. Uç nokta yalnız yayındaki ve `show_in_strips = true` okulların kart alanlarını döndürür. Aynı bileşen `/okullar`'da da kullanılır. Veri gelmezse ya da boşsa şerit hiç yer kaplamaz (yerleşim kayması olmamalı). Admin kaydettiğinde etiket ve ilgili yollar yenilenir. *(Claude'un kararı, inceleme sonrası.)*
- Şerit devlet okulu sonuçlarının görsel dilinden bilinçli olarak ayrışır: farklı zemin, etiket, çerçeve. Puan kartına benzemez.

**Görsel dil.** Bölüm için özenli, kendine ait bir tasarım (blog ve meslek atlası gibi kapsamlı bir dünya). Reklam olduğu belli, ama ucuz ya da afiş kalabalığı gibi durmayan bir görünüm. Ortak Navbar/Footer korunur. Ayrıntılar uygulama aşamasında `impeccable` iş akışıyla, örneklerle kullanıcıya gösterilerek belirlenir. DESIGN.md'ye işlenir.

### Yönetim paneli

- Yan menüde yeni grup "Özel Okullar": `/admin/ozel-okullar` liste, `yeni`, `[id]/duzenle`. Mevcut `.admin` görsel dili ve `components/admin/ui/` parçaları kullanılır.
- Liste: ad, ilçe, durum (Yayında / Zamanlanmış / Süresi doldu / Taslak), reklam tarihleri, "bitişe X gün" uyarısı (14 gün ve altı vurgulu), şerit anahtarı, son 30 günün toplam sayıları.
- Düzenleme: yukarıdaki alanlar; fotoğraf yükleme, sıralama ve silme; konum alanı mevcut `LocationField` ile; ön izleme (ziyaretçi bileşeninin aynısı, yayın durumundan bağımsız); silme onaylı (`ConfirmButton`).
- **Rapor:** seçilen tarih aralığında olay türü başına toplamlar ve günlük tablo. Okula gönderilebilsin diye yazdırılabilir ya da CSV olarak indirilebilir.
- Her server action `requireAdmin()` sonucunu **kontrol eder** (HANDOFF §7: `profile: null` dönebilir); yetki yalnızca RLS'ye bırakılmaz.

### Mevcut sayfalarda değişecek metinler

- `/gizlilik`: Bölüm eklenir. Özel okul tanıtımları ücretlidir; tıklama ve gösterim sayıları kişisel veri olmadan, günlük tuzlu özetle ve IP saklanmadan sayılır. "Bilgilerinizi satmayız ve reklam için kullanmayız" cümlesi doğru kalır.
- `/kullanim`: Ücretli tanıtım içeriğinin okulun beyanı olduğu ve Hedefim Lise'nin bunu doğrulamadığı/üstlenmediği yazılır. "Site ücretsizdir" cümlesi ziyaretçi için doğru kalır.
- `/hakkinda`: Projenin özel okul tanıtımlarından gelir elde ettiği ve bunun devlet okulu verisini, sıralamayı ve puanları etkilemediği yazılır. Mevcut metinde "gönüllü/kâr amacı gütmeyen" anlamına gelen bir ifade varsa düzeltilir. Bunun için canlı metin builder tarafından okunmalı; içerik `AboutProject.tsx` ve site ayarlarında olabilir.
- `PRODUCT.md`: Proje orada "volunteer project" diye tanımlanıyor. Gelir modeli (özel okul tanıtımları) ve ayrım ilkesi ("ücretli içerik devlet okulu verisine, sıralamasına ve puanlarına dokunmaz; her yerde Reklam etiketlidir") eklenir, "volunteer" ifadesi düzeltilir.
- Sitemap: yayındaki özel okul sayfaları ve `/ozel-okullar` eklenir. `llms.txt` / `index.md`: bölümün varlığı "ücretli tanıtım" diye belirtilir, okullar tek tek ajan belgesine yazılmaz.

### Testler

Mevcut düzen: `node --test tests/*.test.mjs`, veritabanı testleri PGlite ile.

- Saf kurallar: yayında olma (sınır günleri, İstanbul saat dilimi), slug, WhatsApp/telefon normalizasyonu, YouTube kimliği, web sitesi adres süzgeci, karıştırma.
- Veritabanı: ziyaretçi yayında olmayan okulu ve fotoğrafını okuyamaz; ziyaretçi sayaç tablolarını okuyamaz ve yazamaz; ziyaretçi `internal_note`'u okuyamaz; olay fonksiyonu sır olmadan, yayında olmayan okul için ve geçersiz türle reddeder; aynı özet aynı gün ikinci kez sayılmaz; tarih kısıtı.
- Action: admin olmayan kullanıcı yazamaz; kayıttan sonra yollar yenilenir.
- **Ayrım testi:** `/okullar`, ana sayfa ölçeği, istatistikler ve tercih listesinin veri yolları `private_schools`'a dokunmaz (en azından sorgu düzeyinde ilgili modüllerin bu tabloyu kullanmadığı denetlenir).

## Builder'a bırakılanlar

- `internal_note` ayrımının biçimi (ayrı tablo ya da sütun yetkisi). Şart: testle kanıt.
- Tekilleştirme tablosunun temizlenme yöntemi.
- Olay uç noktasının biçimi (route handler ya da server action).
- Görsel tasarımın ayrıntıları (`impeccable` ile, kullanıcıya örneklerle gösterilerek).
- Migration numarası ve dosya düzeni.

## Yayın sırası

1. Migration canlıya, kullanıcı onayıyla. Menü öğesi veritabanında görünür eklenir, ama yayında okul olmadığı için kod onu çizmez. Eski kod bu öğeyi tanımadığından bu adımda menüde görünür. Bu yüzden migration ile kod aynı yayında çıkmalı; ya da öğe ayrı bir küçük SQL ile kod yayına girdikten sonra eklenmeli.
2. Kod `main`'e. Yayında okul olmadığı için ziyaretçi hiçbir değişiklik görmez.
3. Admin ilk reklamvereni girer, bölüm kendiliğinden görünür hâle gelir.

Canlıya almadan önce hukuki konunun (657/28, fatura) kullanıcı tarafından netleştirilmesi önerilir.

## Sonraya kalanlar

- Veli bilgi talebi formu: aydınlatma metni, okula aktarım için açık rıza, reşit olmayan ziyaretçi, saklama ve silme süresi, veri işleme sözleşmesi.
- Okulların kendi hesabıyla içerik girmesi.
- İki paketli fiyatlandırma. Veri modeli `show_in_strips` ile buna hazır, kod değişikliği gerekmez.
