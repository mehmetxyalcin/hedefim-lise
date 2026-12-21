import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const db = new PGlite();
const admin = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const SECRET = 'a'.repeat(64);
const migration = readFileSync('supabase/migrations/026_private_schools.sql', 'utf8');
const TODAY = "(now() at time zone 'Europe/Istanbul')::date";

before(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to authenticated, anon;
    create table public.profiles(id uuid primary key, email text, role text);
    alter table profiles enable row level security;
    create policy own_profile on profiles for select to authenticated using(id = auth.uid());
    insert into profiles values ('${admin}','admin@example.test','admin'),('${member}','member@example.test','viewer');
    grant select on profiles to authenticated;
    create table public.navigation_items(id uuid primary key default gen_random_uuid(), label text not null, href text not null, order_index int not null default 0, is_visible boolean not null default true, target text not null default '_self');
    insert into navigation_items(label, href, order_index) values ('Okullar','/okullar',0),('Blog','/blog',5);

    -- 022'deki sunucu sırrı düzeninin aynısı.
    create schema private;
    revoke all on schema private from public, anon, authenticated;
    create table private.app_secrets(name text primary key, value text not null);
    create function private.form_secret_ok(p_secret text) returns boolean language sql stable security definer set search_path = '' as $$
      select p_secret is not null and exists (select 1 from private.app_secrets where name = 'form_rpc' and value = p_secret) $$;
    revoke all on function private.form_secret_ok(text) from public, anon, authenticated;
  `);
  await db.query(`insert into private.app_secrets values ('form_rpc', $1)`, [SECRET]);
  await db.exec(migration);
  // Supabase public tablolara bu yetkileri varsayılan olarak verir; migration
  // sözleşme ve sayaç tablolarından anon yetkisini ayrıca geri alır.
  await db.exec(`
    grant select, insert, update, delete on private_schools, private_school_photos to anon, authenticated;
    grant select, insert, update, delete on private_school_contracts, private_school_daily_stats to authenticated;
    revoke all on private_school_contracts, private_school_daily_stats from anon;
  `);
  await db.exec(`
    insert into private_schools(id, slug, name, district, is_published, ad_starts_on, ad_ends_on) values
      ('10000000-0000-4000-8000-000000000001','yayinda','Yayında Koleji','Yenişehir',true, ${TODAY} - 10, ${TODAY} + 10),
      ('10000000-0000-4000-8000-000000000002','bugun-biter','Bugün Biten Koleji','Mezitli',true, ${TODAY} - 10, ${TODAY}),
      ('10000000-0000-4000-8000-000000000003','yarin-baslar','Yarın Başlayan Koleji','Toroslar',true, ${TODAY} + 1, ${TODAY} + 30),
      ('10000000-0000-4000-8000-000000000004','suresi-doldu','Süresi Dolan Koleji','Tarsus',true, ${TODAY} - 30, ${TODAY} - 1),
      ('10000000-0000-4000-8000-000000000005','taslak','Taslak Koleji','Erdemli',false, ${TODAY} - 10, ${TODAY} + 10);
    insert into private_school_photos(private_school_id, image_url) values
      ('10000000-0000-4000-8000-000000000001','https://cdn.test/a.jpg'),
      ('10000000-0000-4000-8000-000000000005','https://cdn.test/b.jpg');
    insert into private_school_contracts(private_school_id, internal_note) values
      ('10000000-0000-4000-8000-000000000001','Yıllık 12.000 TL, fatura Ocak');
  `);
});
after(() => db.close());

async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? '']);
    return tx.query(sql, params);
  });
}

const LIVE = '10000000-0000-4000-8000-000000000001';
const event = (secret, school, kind, hash) =>
  as(null, 'select public.record_private_school_event($1, $2, $3, $4) as counted', [secret, school, kind, hash]);

test('visitors see only schools whose ad is live today (end day included)', async () => {
  for (const user of [null, member]) {
    const slugs = (await as(user, 'select slug from private_schools order by slug')).rows.map((r) => r.slug);
    assert.deepEqual(slugs, ['bugun-biter', 'yayinda'], `user ${user}`);
  }
  assert.equal((await as(admin, 'select count(*)::int as n from private_schools')).rows[0].n, 5);
});

test('photos of draft or expired schools stay hidden from visitors', async () => {
  const urls = (await as(null, 'select image_url from private_school_photos')).rows.map((r) => r.image_url);
  assert.deepEqual(urls, ['https://cdn.test/a.jpg']);
  assert.equal((await as(admin, 'select count(*)::int as n from private_school_photos')).rows[0].n, 2);
});

test('contract notes and counters are unreadable for visitors and members', async () => {
  await assert.rejects(as(null, 'select * from private_school_contracts'), /permission denied/);
  await assert.rejects(as(null, 'select * from private_school_daily_stats'), /permission denied/);
  assert.equal((await as(member, 'select * from private_school_contracts')).rows.length, 0);
  assert.equal((await as(member, 'select * from private_school_daily_stats')).rows.length, 0);
  assert.equal((await as(admin, 'select internal_note from private_school_contracts')).rows[0].internal_note, 'Yıllık 12.000 TL, fatura Ocak');
  await assert.rejects(as(null, 'select * from private.private_school_event_seen'), /permission denied/);
});

test('only admins write schools, photos and contracts', async () => {
  const insert = `insert into private_schools(slug, name, district, ad_starts_on, ad_ends_on) values ('x-koleji','X Koleji','Akdeniz', current_date, current_date)`;
  await assert.rejects(as(member, insert), /row-level security/);
  await assert.rejects(as(null, insert), /row-level security|permission denied/);
  const updated = await as(member, `update private_schools set name = 'Ele geçirildi' where slug = 'yayinda' returning id`);
  assert.equal(updated.rows.length, 0);
  await assert.rejects(as(member, `insert into private_school_contracts(private_school_id, internal_note) values ('${LIVE}', 'x')`), /row-level security|duplicate/);
  await as(admin, insert);
  await as(admin, `update private_school_contracts set internal_note = 'Yeni not' where private_school_id = '${LIVE}'`);
  assert.equal((await db.query(`select internal_note from private_school_contracts`)).rows[0].internal_note, 'Yeni not');
  await as(admin, `delete from private_schools where slug = 'x-koleji'`);
});

test('nobody but the event function writes counters', async () => {
  await assert.rejects(as(admin, `insert into private_school_daily_stats values ('${LIVE}', current_date, 'page_view', 99)`), /row-level security/);
});

test('events need the server secret, a valid kind and a live school', async () => {
  await assert.rejects(event(null, LIVE, 'page_view', 'h1'), /form:forbidden/);
  await assert.rejects(event('b'.repeat(64), LIVE, 'page_view', 'h1'), /form:forbidden/);
  await assert.rejects(event(SECRET, LIVE, 'click_everything', 'h1'), /ps:invalid/);
  await assert.rejects(event(SECRET, LIVE, 'page_view', ''), /ps:invalid/);
  await assert.rejects(event(SECRET, LIVE, 'page_view', 'x'.repeat(129)), /ps:invalid/);
  for (const school of ['10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000005']) {
    await assert.rejects(event(SECRET, school, 'page_view', 'h1'), /ps:invalid/, school);
  }
});

test('the same visitor counts once per school, kind and day', async () => {
  assert.equal((await event(SECRET, LIVE, 'click_phone', 'h1')).rows[0].counted, true);
  assert.equal((await event(SECRET, LIVE, 'click_phone', 'h1')).rows[0].counted, false);
  assert.equal((await event(SECRET, LIVE, 'click_phone', 'h2')).rows[0].counted, true);
  assert.equal((await event(SECRET, LIVE, 'page_view', 'h1')).rows[0].counted, true);
  const rows = (await db.query(`select kind, count from private_school_daily_stats where private_school_id = '${LIVE}' order by kind`)).rows;
  assert.deepEqual(rows, [{ kind: 'click_phone', count: 2 }, { kind: 'page_view', count: 1 }]);
});

test('yesterday\'s dedupe rows are cleared on the next event', async () => {
  await db.query(`insert into private.private_school_event_seen values ('eski', ${TODAY} - 1, '${LIVE}', 'page_view')`);
  await event(SECRET, LIVE, 'list_impression', 'h3');
  const n = (await db.query(`select count(*)::int as n from private.private_school_event_seen where day < ${TODAY}`)).rows[0].n;
  assert.equal(n, 0);
});

test('constraints reject bad slugs, reversed dates, half coordinates and unsafe links', async () => {
  const base = (cols, vals) => `insert into private_schools(slug, name, district, ad_starts_on, ad_ends_on${cols}) values ${vals}`;
  for (const sql of [
    base('', `('Büyük Harf','Ad','Akdeniz', current_date, current_date)`),
    base('', `('ters-tarih','Ad','Akdeniz', current_date, current_date - 1)`),
    base(', latitude', `('yarim','Ad','Akdeniz', current_date, current_date, 36.8)`),
    base(', latitude, longitude', `('disarida','Ad','Akdeniz', current_date, current_date, 48.8, 2.3)`),
    base(', website', `('js','Ad','Akdeniz', current_date, current_date, 'javascript:alert(1)')`),
    base(', phone', `('tel','Ad','Akdeniz', current_date, current_date, '0324 123')`),
    base(', summary', `('uzun','Ad','Akdeniz', current_date, current_date, '${'x'.repeat(221)}')`),
    base('', `('yayinda','Ad','Akdeniz', current_date, current_date)`),
  ]) await assert.rejects(db.query(sql), undefined, sql);
});

test('adds one visible menu item, and re-running the migration is idempotent', async () => {
  await db.exec(migration);
  const nav = (await db.query(`select label, order_index, is_visible from navigation_items where href = '/ozel-okullar'`)).rows;
  assert.deepEqual(nav, [{ label: 'Özel Okullar', order_index: 6, is_visible: true }]);
});
