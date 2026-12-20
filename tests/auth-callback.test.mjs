import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';

function load(file, dependencies = {}, globals = {}) {
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports, URL, console: { error() {} }, ...globals,
    require: (name) => {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

const env = { NEXT_PUBLIC_SITE_URL: 'https://hedefimlise.com' };
const site = load('src/lib/site.ts', {}, { process: { env } });
const messages = load('src/lib/admin-login-messages.ts');

function callback(exchangeError = null) {
  return load('src/app/auth/callback/route.ts', {
    'next/server': { NextResponse: { redirect: (url) => ({ location: url.toString() }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: exchangeError }) } }) },
    '@/lib/admin-login-messages': messages,
    '@/lib/site': site,
  });
}

// Hostinger'da istek, CDN arkasındaki iç adresle gelir.
const internal = (query) => ({ url: `https://0.0.0.0:3000/auth/callback?${query}` });

test('redirects to the public site, not the internal address', async () => {
  const { GET } = callback();
  const ok = await GET(internal('code=abc&next=%2Fadmin%2Fblog'));
  assert.equal(ok.location, 'https://hedefimlise.com/admin/blog');
  const missing = await GET(internal(''));
  assert.match(missing.location, /^https:\/\/hedefimlise\.com\/admin\/login\?error=/);
});

test('error links show the fixed message, never error_description', async () => {
  const { GET } = callback();
  const res = await GET(internal('error=access_denied&error_description=Sahte%20mesaj'));
  const shown = new URL(res.location).searchParams.get('error');
  assert.equal(shown, messages.LOGIN_ERRORS.linkInvalid);
});

test('a failed code exchange and an unsafe next both stay on the site', async () => {
  const failed = await callback(new Error('bad code')).GET(internal('code=abc'));
  assert.equal(new URL(failed.location).searchParams.get('error'), messages.LOGIN_ERRORS.sessionFailed);
  const offsite = await callback().GET(internal('code=abc&next=%2F%2Fevil.example'));
  assert.equal(offsite.location, 'https://hedefimlise.com/admin');
});
