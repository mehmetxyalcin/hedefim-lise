import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const db = new PGlite();
const admin = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const SECRET = 'a'.repeat(64);
const read = (name) => readFileSync(`supabase/migrations/${name}`, 'utf8');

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

    create table public.schools(id serial primary key, name text, is_active boolean default true);
    insert into schools(name, is_active) values ('Aktif Lise', true), ('Kapalı Lise', false);

    -- Canlıdaki contact_messages (kurulumu migration'da yok).
    create table public.contact_messages(
      id uuid primary key default gen_random_uuid(), name text not null, email text not null, phone text,
      subject text not null, school_id integer references schools(id), school_name_text text,
      message text not null, status text not null default 'unread', created_at timestamptz not null default now());
    alter table contact_messages enable row level security;
    create policy public_insert on contact_messages for insert to public with check (true);
    grant select, insert, update, delete on contact_messages to anon, authenticated;

    -- Supabase storage taslağı.
    create schema storage;
    grant usage on schema storage to anon, authenticated;
    create table storage.buckets(id text primary key, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    insert into storage.buckets values ('school-images', true, 1048576, null), ('site-assets', true, null, null);
    create table storage.objects(id serial primary key, bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant usage on sequence storage.objects_id_seq to anon, authenticated;
    create policy "authenticated users can upload school images" on storage.objects for insert to authenticated with check (bucket_id = 'school-images');
    create policy "public can view school images" on storage.objects for select to public using (bucket_id = 'school-images');
  `);
  await db.exec(read('010_faqs.sql'));
  await db.exec(read('021_qa_center.sql'));
  await db.exec(read('022_security_hardening.sql'));
  await db.query(`insert into private.app_secrets(name, value) values ('form_rpc', $1)`, [SECRET]);
});
after(() => db.close());

async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? '']);
    return tx.query(sql, params);
  });
}

const contact = (secret, overrides = {}) => {
  const v = { name: 'Ayşe Yılmaz', email: 'ayse@example.test', subject: 'Diğer', message: 'Merhaba, bir sorum olacaktı lütfen.', hash: null, school: null, ...overrides };
  return as(null, `select public.submit_contact_message($1, $2, $3, $4, $5, null, $6, null, $7)`,
    [secret, v.name, v.email, v.subject, v.message, v.school, v.hash]);
};

test('only admins can write school images; buckets accept images only', async () => {
  await assert.rejects(as(member, `insert into storage.objects(bucket_id, name) values ('school-images', 'x.jpg')`), /row-level security/);
  await as(admin, `insert into storage.objects(bucket_id, name) values ('school-images', 'ok.jpg')`);
  const buckets = (await db.query(`select id, allowed_mime_types, file_size_limit from storage.buckets order by id`)).rows;
  assert.ok(!buckets[0].allowed_mime_types.includes('image/svg+xml'));
  assert.ok(buckets[0].allowed_mime_types.includes('image/jpeg'));
  assert.ok(buckets[1].allowed_mime_types.includes('image/svg+xml'));
  assert.equal(Number(buckets[1].file_size_limit), 5242880);
});

test('the secret table is unreachable for visitors and members', async () => {
  await assert.rejects(as(null, 'select * from private.app_secrets'), /permission denied/);
  await assert.rejects(as(member, 'select * from private.app_secrets'), /permission denied/);
  await assert.rejects(as(null, `select private.form_secret_ok('x')`), /permission denied/);
});

test('contact messages need the server secret and valid fields', async () => {
  await assert.rejects(contact(null), /form:forbidden/);
  await assert.rejects(contact('b'.repeat(64)), /form:forbidden/);
  await assert.rejects(contact(SECRET, { message: 'kısa' }), /contact:invalid/);
  await assert.rejects(contact(SECRET, { email: 'olmaz' }), /contact:invalid/);
  await assert.rejects(contact(SECRET, { message: 'x'.repeat(5001) }), /contact:invalid/);
  await assert.rejects(contact(SECRET, { school: 2 }), /contact:school/);
  await contact(SECRET, { school: 1 });
  const row = (await db.query(`select status, school_id from contact_messages`)).rows.at(-1);
  assert.deepEqual(row, { status: 'unread', school_id: 1 });
});

test('contact messages are limited to five per client per hour', async () => {
  for (let i = 0; i < 5; i += 1) await contact(SECRET, { hash: 'abc' });
  await assert.rejects(contact(SECRET, { hash: 'abc' }), /contact:rate_limited/);
  await contact(SECRET, { hash: 'def' });
});

test('visitor questions need the server secret', async () => {
  await assert.rejects(as(null, `select public.submit_visitor_question(null, 'Pansiyon ücreti ne kadar acaba?')`), /form:forbidden/);
  const token = (await as(null, `select public.submit_visitor_question($1, 'Pansiyon ücreti ne kadar acaba?', null, null, 'Ece', 'q1') as t`, [SECRET])).rows[0].t;
  assert.match(token, /^[0-9a-f]{64}$/);
  const status = (await as(null, `select status from public.get_question_status($1)`, [token])).rows[0];
  assert.equal(status.status, 'new');
});

test('stage two closes the legacy paths and keeps the new ones working', async () => {
  // Eski yollar 023'ten önce açık (canlıdaki eski kod için).
  await as(null, `insert into contact_messages(name, email, subject, message) values ('Eski', 'e@example.test', 'Diğer', 'Eski kodun gönderdiği mesaj burada.')`);
  await db.exec(read('023_close_legacy_form_paths.sql'));
  await assert.rejects(
    as(null, `insert into contact_messages(name, email, subject, message) values ('Yeni', 'y@example.test', 'Diğer', 'Doğrudan eklemeye çalışan mesaj.')`),
    /row-level security|permission denied/,
  );
  await assert.rejects(as(null, `select submit_question('Eski fonksiyon sorusu burada')`), /does not exist/);
  await contact(SECRET, { hash: 'ghi' });
  await as(null, `select public.submit_visitor_question($1, 'Yeni yoldan gelen soru metni', null, null, null, 'q2')`, [SECRET]);
});
