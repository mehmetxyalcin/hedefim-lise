import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync('src/lib/admin-login-messages.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, Set });
const { LOGIN_ERRORS, safeLoginError } = exports;

test('shows the site\'s own login messages unchanged', () => {
  for (const message of Object.values(LOGIN_ERRORS)) assert.equal(safeLoginError(message), message);
});

test('replaces any text from the address bar with the generic message', () => {
  assert.equal(safeLoginError('Hesabınız kilitlendi, 0850 000 00 00 numarasını arayın'), LOGIN_ERRORS.failed);
  assert.equal(safeLoginError('<script>alert(1)</script>'), LOGIN_ERRORS.failed);
  assert.equal(safeLoginError(undefined), null);
  assert.equal(safeLoginError(''), null);
});

test('unknown accounts get the same message as a wrong password', () => {
  const source = readFileSync('src/app/admin/login/actions.ts', 'utf8');
  assert.ok(!source.includes('kayıtlı kullanıcı bulunamadı'));
  assert.match(source, /"user not found"\)[\s\S]*?return LOGIN_ERRORS\.invalidCredentials/);
});

test('login redirects use the shared list, not literal text', () => {
  for (const file of ['src/app/admin/login/actions.ts', 'src/app/auth/callback/route.ts', 'src/lib/admin-auth.ts', 'src/proxy.ts']) {
    const source = readFileSync(file, 'utf8');
    assert.ok(!/error=\$\{encodeURIComponent\("/.test(source), `${file} still passes literal error text`);
    assert.ok(!source.includes('authErrorDescription ??'), `${file} still shows the URL's error_description`);
  }
});
