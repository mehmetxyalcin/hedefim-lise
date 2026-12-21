import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
function load(file) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, URL, Intl, Date, Math, console, require: (name) => {
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`);
    return require(name);
  } });
  return exports;
}
const ps = load('src/lib/private-schools.ts');
const types = load('src/types/privateSchool.ts');
// vm bağlamındaki diziler başka realm'den gelir; deepEqual için düz kopya.
const plain = (value) => JSON.parse(JSON.stringify(value));

const ad = (overrides = {}) => ({ isPublished: true, adStartsOn: '2026-12-01', adEndsOn: '2026-12-22', ...overrides });

test('Istanbul day decides the ad window, not UTC', () => {
  const lateUtc = new Date('2026-12-22T21:30:00Z'); // İstanbul'da 23 Aralık 00:30
  assert.equal(ps.istanbulToday(lateUtc), '2026-12-23');
  assert.equal(ps.istanbulToday(new Date('2026-12-21T21:30:00Z')), '2026-12-22');
  assert.equal(ps.isLive(ad(), ps.istanbulToday(new Date('2026-12-21T21:30:00Z'))), true);
  assert.equal(ps.isLive(ad(), ps.istanbulToday(lateUtc)), false);
});

test('start and end days are both inside the window', () => {
  assert.equal(ps.isLive(ad(), '2026-12-01'), true);
  assert.equal(ps.isLive(ad(), '2026-12-22'), true);
  assert.equal(ps.isLive(ad(), '2026-11-30'), false);
  assert.equal(ps.isLive(ad(), '2026-12-23'), false);
  assert.equal(ps.isLive(ad({ isPublished: false }), '2026-12-10'), false);
});

test('status and days left', () => {
  assert.equal(ps.adStatus(ad({ isPublished: false }), '2026-12-10'), 'draft');
  assert.equal(ps.adStatus(ad(), '2026-11-01'), 'scheduled');
  assert.equal(ps.adStatus(ad(), '2026-12-10'), 'live');
  assert.equal(ps.adStatus(ad(), '2027-01-01'), 'expired');
  assert.equal(ps.daysLeft(ad(), '2026-12-22'), 0);
  assert.equal(ps.daysLeft(ad(), '2026-12-08'), 14);
  assert.equal(ps.isValidDate('2026-02-30'), false);
  assert.equal(ps.isValidDate('2026-02-28'), true);
});

test('Turkish phone numbers normalize to +90', () => {
  assert.equal(ps.normalizePhone('0 (324) 123 45 67'), '+903241234567');
  assert.equal(ps.normalizePhone('5551234567'), '+905551234567');
  assert.equal(ps.normalizePhone('+90 555 123 45 67'), '+905551234567');
  assert.equal(ps.normalizePhone('0090 850 123 45 67'), '+908501234567');
  assert.equal(ps.normalizePhone('123'), null);
  assert.equal(ps.normalizePhone('0 (124) 123 45 67'), null);
  assert.equal(ps.formatPhone('+903241234567'), '0324 123 45 67');
  assert.equal(ps.whatsappLink('+905551234567'), 'https://wa.me/905551234567');
});

test('only YouTube videos are accepted', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'youtu.be/dQw4w9WgXcQ',
    'https://youtube.com/shorts/dQw4w9WgXcQ?feature=share',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  ]) assert.equal(ps.youtubeId(url), 'dQw4w9WgXcQ', url);
  for (const url of ['https://vimeo.com/1', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtube.com/watch?v=short', '']) {
    assert.equal(ps.youtubeId(url), null, url);
  }
});

test('websites must be http or https', () => {
  assert.equal(ps.safeWebsite('javascript:alert(1)'), null);
  assert.equal(ps.safeWebsite('data:text/html,x'), null);
  assert.equal(ps.safeWebsite('ftp://okul.k12.tr'), null);
  assert.equal(ps.safeWebsite('https://user:pw@okul.k12.tr'), null);
  assert.equal(ps.safeWebsite('localhost'), null);
  assert.equal(ps.safeWebsite('ornek.k12.tr'), 'https://ornek.k12.tr/');
  assert.equal(ps.safeWebsite('http://ornek.com/kayit?x=1'), 'http://ornek.com/kayit?x=1');
});

test('instagram handles and emails', () => {
  assert.equal(ps.instagramHandle('@okul.mersin'), 'okul.mersin');
  assert.equal(ps.instagramHandle('https://www.instagram.com/okul_mersin/?hl=tr'), 'okul_mersin');
  assert.equal(ps.instagramHandle('okul mersin'), null);
  assert.equal(ps.normalizeEmail(' kayit@okul.k12.tr '), 'kayit@okul.k12.tr');
  assert.equal(ps.normalizeEmail('olmaz'), null);
});

test('shuffle keeps every item and does not touch the input', () => {
  const input = [1, 2, 3, 4, 5];
  const out = ps.shuffle(input, () => 0);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.notDeepEqual(plain(out), input);
});

test('event kinds match the database list', () => {
  const sql = readFileSync('supabase/migrations/026_private_schools.sql', 'utf8');
  for (const kind of ps.EVENT_KINDS) assert.ok(sql.includes(`'${kind}'`), kind);
  assert.equal(ps.isEventKind('page_view'), true);
  assert.equal(ps.isEventKind('drop table'), false);
});

test('menu hides the private school link until a school is live', () => {
  const items = [{ href: '/okullar' }, { href: '/ozel-okullar' }, { href: '/ozel-okullar/' }, { href: '/blog' }];
  assert.deepEqual(plain(ps.navItemsForLiveState(items, false)), [{ href: '/okullar' }, { href: '/blog' }]);
  assert.equal(ps.navItemsForLiveState(items, true).length, 4);
});

test('list fields split on lines and commas, dedupe case-insensitively', () => {
  assert.deepEqual(plain(ps.parseList('İngilizce\nAlmanca, ingilizce\n\n')), ['İngilizce', 'Almanca']);
});

test('rows map to cards; cover falls back to the first photo', () => {
  const row = {
    id: 'x', slug: 'ornek', name: 'Örnek Koleji', district: 'Mezitli', address: ' ', latitude: 36.8, longitude: 34.6,
    summary: ' Kısa ', description: null, programs: ['Anadolu Lisesi', ''], cover_image_url: null, logo_url: null,
    video_url: null, admission_note: null, scholarship_note: null, tuition_note: '', facilities_note: null, languages: null,
    has_transport: true, has_meals: null, has_boarding: false, phone: null, whatsapp: null, website: null, email: null,
    instagram: null, is_published: true, ad_starts_on: '2026-12-01', ad_ends_on: '2026-12-31', show_in_strips: true,
    private_school_photos: [{ id: 'b', image_url: 'b.jpg', alt_text: null, sort_order: 2 }, { id: 'a', image_url: 'a.jpg', alt_text: '', sort_order: 1 }],
  };
  const school = types.mapPrivateSchool(row);
  assert.equal(school.address, null);
  assert.equal(school.tuitionNote, null);
  assert.deepEqual(plain(school.programs), ['Anadolu Lisesi']);
  assert.deepEqual(plain(school.coordinates), { latitude: 36.8, longitude: 34.6 });
  assert.equal(school.photos[0].imageUrl, 'a.jpg');
  const card = types.toCard(school);
  assert.equal(card.coverImageUrl, 'a.jpg');
  assert.equal(card.summary, 'Kısa');
  assert.equal('internalNote' in card, false);
  assert.ok(!types.PRIVATE_SCHOOL_SELECT.includes('contract'));
});

test('state school data paths never read private school tables', () => {
  // Ücretli içerik devlet okulu verisine, sıralamasına ve puanlarına dokunmaz:
  // bu dosyalar özel okul tablosunu ya da okuma modülünü kullanmamalı.
  const files = [
    'src/app/(site)/okullar/[slug]/page.tsx',
    'src/app/(site)/istatistikler/page.tsx',
    'src/app/(site)/tercihlerim/page.tsx',
    'src/lib/supabase/public.ts',
    'src/lib/supabase/schoolDetail.ts',
    'src/lib/school-scores.ts',
    'src/components/schools/SchoolList.tsx',
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /private_school|private-schools/, file);
  }
  // /okullar listesi yalnız şerit bileşenini içerir; sorgusu özel okul tablosuna gitmez.
  const list = readFileSync('src/app/(site)/okullar/page.tsx', 'utf8');
  assert.doesNotMatch(list, /private_school|private-schools-data/);
  assert.match(list, /<PrivateSchoolStrip \/>[\s\S]*<\/>/);
});
