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
  vm.runInNewContext(code, { exports, URL, Request, Response, Intl, Date, console, process: { env: { NEXT_PUBLIC_SITE_URL: 'https://hedefimlise.com' } }, require: (name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
    return require(name);
  } });
  return exports;
}

const SCHOOL = '10000000-0000-4000-8000-000000000001';
const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

function setup({ secret = 'a'.repeat(64), hash = 'h'.repeat(64), rpcError = null } = {}) {
  const calls = [];
  const api = load('src/lib/private-school-events.ts', {
    '@/lib/supabase/static': { createStaticClient: () => ({ rpc: async (name, args) => { calls.push([name, args]); return { error: rpcError }; } }) },
    '@/lib/visitor-forms': { formRpcSecret: () => secret, visitorClientHash: async () => hash },
  });
  return { calls, api };
}

const request = (body, headers = {}) => new Request('https://hedefimlise.com/api/ozel-okullar/olay', {
  method: 'POST',
  headers: { 'user-agent': BROWSER, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('a valid event reaches the database with the server secret', async () => {
  const { calls, api } = setup();
  assert.equal(await api.recordPrivateSchoolEvent(request({ school: SCHOOL, kind: 'click_phone' }, { origin: 'https://hedefimlise.com' })), 'counted');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'record_private_school_event');
  assert.equal(calls[0][1].p_secret, 'a'.repeat(64));
  assert.equal(calls[0][1].p_kind, 'click_phone');
  assert.equal(calls[0][1].p_school_id, SCHOOL);
});

test('visitors are counted when the server sits behind a proxy and sees its own address', async () => {
  const proxied = (headers) => new Request('http://localhost:3000/api/ozel-okullar/olay', {
    method: 'POST',
    headers: { 'user-agent': BROWSER, ...headers },
    body: JSON.stringify({ school: SCHOOL, kind: 'page_view' }),
  });
  const cases = [
    [{ origin: 'https://hedefimlise.com' }, 'counted'],
    [{ origin: 'https://www.hedefimlise.com', host: 'www.hedefimlise.com' }, 'counted'],
    [{ origin: 'http://localhost:3100', host: 'localhost:3100' }, 'counted'],
    [{ origin: 'https://baska-site.test', host: 'hedefimlise.com' }, 'skipped'],
    [{ origin: 'null', host: 'hedefimlise.com' }, 'skipped'],
  ];
  for (const [headers, expected] of cases) {
    const { calls, api } = setup();
    assert.equal(await api.recordPrivateSchoolEvent(proxied(headers)), expected, JSON.stringify(headers));
    assert.equal(calls.length, expected === 'counted' ? 1 : 0);
  }
});

test('bots, other sites, bad bodies and unknown kinds never reach the database', async () => {
  const cases = [
    request({ school: SCHOOL, kind: 'page_view' }, { 'user-agent': 'Googlebot/2.1' }),
    request({ school: SCHOOL, kind: 'page_view' }, { 'user-agent': '' }),
    request({ school: SCHOOL, kind: 'page_view' }, { origin: 'https://baska-site.test' }),
    request({ school: 'not-a-uuid', kind: 'page_view' }),
    request({ school: SCHOOL, kind: 'drop_table' }),
    request('{bozuk json'),
    request('x'.repeat(600)),
  ];
  for (const req of cases) {
    const { calls, api } = setup();
    assert.equal(await api.recordPrivateSchoolEvent(req), 'skipped');
    assert.equal(calls.length, 0);
  }
});

test('without the secret or a client hash nothing is counted', async () => {
  for (const options of [{ secret: null }, { hash: null }]) {
    const { calls, api } = setup(options);
    assert.equal(await api.recordPrivateSchoolEvent(request({ school: SCHOOL, kind: 'page_view' })), 'skipped');
    assert.equal(calls.length, 0);
  }
});

test('a refused event is reported as skipped', async () => {
  const { api } = setup({ rpcError: { message: 'ps:invalid' } });
  assert.equal(await api.recordPrivateSchoolEvent(request({ school: SCHOOL, kind: 'page_view' })), 'skipped');
});

test('the route answers 204 whatever happens', async () => {
  const route = load('src/app/api/ozel-okullar/olay/route.ts', {
    '@/lib/private-school-events': { recordPrivateSchoolEvent: async () => 'skipped' },
  });
  const response = await route.POST(request('{}'));
  assert.equal(response.status, 204);
});
