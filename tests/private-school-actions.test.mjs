import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, URL, FormData, File, Blob, Intl, Date, Math, console, require: (name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
    return require(name);
  } });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const uuid = '12345678-1234-1234-1234-123456789012';
const photoA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const photoB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const form = (values) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const item of Array.isArray(v) ? v : [v]) f.append(k, item);
  return f;
};
const valid = {
  name: 'Örnek Koleji Anadolu Lisesi', district: 'Yenişehir', status: 'yayinda',
  ad_starts_on: '2027-01-01', ad_ends_on: '2027-06-30', summary: 'Kısa tanıtım', programs: 'Anadolu Lisesi\nFen Lisesi',
  phone: '0324 123 45 67', whatsapp: '0555 123 45 67', website: 'okul.k12.tr', instagram: '@ornekkoleji',
  video_url: 'https://youtu.be/dQw4w9WgXcQ', location: '36.80, 34.60', show_in_strips: 'on', internal_note: 'Yıllık sözleşme',
  has_transport: 'var', has_meals: 'yok', has_boarding: '',
};

const admin = load('src/lib/admin-private-schools.ts');

test('the form reader normalizes contacts, lists and dates', () => {
  const parsed = admin.readPrivateSchoolForm(form(valid));
  assert.ok(!('error' in parsed));
  const r = parsed.record;
  assert.equal(r.slug, 'ornek-koleji-anadolu-lisesi');
  assert.equal(r.phone, '+903241234567');
  assert.equal(r.whatsapp, '+905551234567');
  assert.equal(r.website, 'https://okul.k12.tr/');
  assert.equal(r.instagram, 'ornekkoleji');
  assert.equal(r.video_url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.deepEqual(plain(r.programs), ['Anadolu Lisesi', 'Fen Lisesi']);
  assert.equal(r.latitude, 36.8);
  assert.equal(r.has_transport, true);
  assert.equal(r.has_meals, false);
  assert.equal(r.has_boarding, null);
  assert.equal(r.is_published, true);
  assert.equal(r.show_in_strips, true);
  assert.equal(parsed.internalNote, 'Yıllık sözleşme');
});

test('hostile or malformed input is refused with a Turkish message', () => {
  for (const [key, value] of [
    ['website', 'javascript:alert(1)'], ['video_url', 'https://vimeo.com/1'], ['phone', '123'], ['whatsapp', 'abc'],
    ['ad_ends_on', '2026-12-31'], ['ad_starts_on', '2027-02-30'], ['district', 'Paris'], ['name', 'X'],
    ['status', 'arsiv'], ['location', '48.8, 2.3'], ['summary', 'x'.repeat(221)], ['instagram', 'iki kelime'], ['id', 'not-a-uuid'],
  ]) {
    const result = admin.readPrivateSchoolForm(form({ ...valid, [key]: value }));
    assert.ok('error' in result, `${key}=${value}`);
    assert.match(result.error, /[a-zçğıöşü]/i);
  }
});

test('daily table fills empty days and CSV uses semicolons with a BOM', () => {
  const rows = [{ day: '2027-01-02', kind: 'page_view', count: 3 }, { day: '2027-01-02', kind: 'click_phone', count: 1 }, { day: '2027-01-02', kind: 'junk', count: 9 }];
  const table = admin.dailyTable(rows, '2027-01-01', '2027-01-03');
  assert.deepEqual(plain(table.map((row) => row.day)), ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(table[1].counts.page_view, 3);
  assert.equal(admin.clickTotal(admin.totalsByKind(rows)), 1);
  const ps = load('src/lib/private-schools.ts');
  const csv = admin.statsCsv('Okul; "A"', table, ps.EVENT_LABELS);
  assert.ok(csv.startsWith('\uFEFF"Okul; ""A""'));
  assert.ok(csv.includes('2027-01-02;0;0;3;1;0;0;0;0;0'));
});

function actions(responder = () => ({ data: { id: uuid }, error: null })) {
  const calls = [];
  const db = {
    from(table) {
      calls.push(['from', table]);
      const chain = {};
      for (const method of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'in', 'single', 'maybeSingle']) chain[method] = (...args) => { calls.push([method, ...args]); return chain; };
      chain.then = (resolve, reject) => Promise.resolve(responder(calls, table)).then(resolve, reject);
      return chain;
    },
    storage: { from() { return { upload: async (...args) => { calls.push(['upload', ...args]); return { error: null }; }, getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }) }; } },
  };
  const revalidated = [];
  const redirect = (url) => { throw new Error(`REDIRECT:${decodeURIComponent(url)}`); };
  let authed = true;
  const api = load('src/app/admin/ozel-okullar/actions.ts', {
    '@/lib/admin-auth': { requireAdmin: async () => { if (!authed) redirect('/admin/login?error=yetki'); return { supabase: db, profile: { role: 'admin' }, user: { id: uuid } }; } },
    '@/lib/private-schools-data': { PRIVATE_SCHOOLS_TAG: 'private-schools' },
    'next/navigation': { redirect },
    'next/cache': { revalidatePath: (path) => revalidated.push(path), revalidateTag: (tag) => revalidated.push(`tag:${tag}`) },
  });
  return { calls, api, revalidated, deny: () => { authed = false; } };
}

test('a non-admin is sent to login before anything is written', async () => {
  const { calls, api, deny } = actions();
  deny();
  await assert.rejects(api.savePrivateSchool(null, form(valid)), /REDIRECT:\/admin\/login/);
  assert.equal(calls.length, 0);
});

test('invalid input returns a message and never touches the database', async () => {
  const { calls, api } = actions();
  const result = await api.savePrivateSchool(null, form({ ...valid, website: 'javascript:alert(1)' }));
  assert.equal(result.success, false);
  assert.equal(calls.length, 0);
});

test('a new school is inserted with its contract note, refreshes strips and opens its editor', async () => {
  const { calls, api, revalidated } = actions();
  await assert.rejects(api.savePrivateSchool(null, form(valid)), new RegExp(`REDIRECT:/admin/ozel-okullar/${uuid}/duzenle\\?success=`));
  const inserted = calls.find((c) => c[0] === 'insert')[1];
  assert.equal(inserted.slug, 'ornek-koleji-anadolu-lisesi');
  assert.equal('internal_note' in inserted, false);
  const contract = calls.find((c) => c[0] === 'upsert')[1];
  assert.deepEqual({ id: contract.private_school_id, note: contract.internal_note }, { id: uuid, note: 'Yıllık sözleşme' });
  for (const path of ['tag:private-schools', '/ozel-okullar', '/ozel-okullar/ornek-koleji-anadolu-lisesi', '/', '/okullar', '/sitemap.xml']) {
    assert.ok(revalidated.includes(path), path);
  }
});

test('updating keeps photo order, removes the unticked ones and refuses an eleventh photo', async () => {
  const existing = { slug: 'eski-adres', cover_image_url: null, logo_url: null, private_school_photos: [{ id: photoA }, { id: photoB }] };
  const responder = (calls) => {
    if (calls.at(-1)[0] === 'maybeSingle') return { data: existing, error: null };
    return { data: { id: uuid }, error: null };
  };
  const { calls, api, revalidated } = actions(responder);
  const result = await api.savePrivateSchool(null, form({ ...valid, id: uuid, photo_order: [photoB, photoA], remove_photo: photoA, [`photo_alt_${photoB}`]: 'Bina' }));
  assert.equal(result.success, true);
  const removed = calls.find((c) => c[0] === 'in');
  assert.deepEqual(plain(removed[2]), [photoA]);
  const sortUpdate = calls.find((c) => c[0] === 'update' && 'sort_order' in c[1]);
  assert.deepEqual(plain(sortUpdate[1]), { sort_order: 0, alt_text: 'Bina' });
  assert.ok(revalidated.includes('/ozel-okullar/eski-adres'));

  const eight = Array.from({ length: 8 }, (_, i) => new File([new Uint8Array(10)], `t${i}.jpg`, { type: 'image/jpeg' }));
  const { calls: calls3, api: api3 } = actions(responder);
  const full = await api3.savePrivateSchool(null, form({ ...valid, id: uuid, photo_order: [photoA, photoB], photo_files: eight }));
  assert.equal(full.success, true);
  assert.equal(calls3.filter((c) => c[0] === 'upload').length, 8);

  const many = Array.from({ length: 9 }, (_, i) => new File([new Uint8Array(10)], `f${i}.jpg`, { type: 'image/jpeg' }));
  const { calls: calls2, api: api2 } = actions(responder);
  const refused = await api2.savePrivateSchool(null, form({ ...valid, id: uuid, photo_order: [photoA, photoB], photo_files: many }));
  assert.equal(refused.success, false);
  assert.match(refused.message, /En fazla 10 fotoğraf/);
  assert.equal(calls2.some((c) => c[0] === 'upload' || c[0] === 'update'), false);
});

test('SVG uploads are refused', async () => {
  const { calls, api } = actions();
  const svg = new File(['<svg onload=alert(1)>'], 'x.svg', { type: 'image/svg+xml' });
  const result = await api.savePrivateSchool(null, form({ ...valid, cover_file: svg }));
  assert.equal(result.success, false);
  assert.equal(calls.some((c) => c[0] === 'insert'), false);
});
