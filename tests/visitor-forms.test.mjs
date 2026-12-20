import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const exports = {};
const require = (name) => (name === 'node:crypto' ? { createHash() {} } : { headers() {} });
vm.runInNewContext(ts.transpileModule(readFileSync('src/lib/visitor-forms.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require, process, Date, Number, Boolean });
const { clientIpFrom, looksLikeBot } = exports;
const h = (values) => ({ get: (name) => values[name] ?? null });

test('uses the address the CDN appended, not one the visitor wrote', () => {
  assert.equal(clientIpFrom(h({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' })), '203.0.113.7');
  assert.equal(clientIpFrom(h({ 'x-forwarded-for': '203.0.113.7' })), '203.0.113.7');
  assert.equal(clientIpFrom(h({ 'x-forwarded-for': ' 9.9.9.9 ,  203.0.113.7 , ' })), '203.0.113.7');
});

test('falls back to X-Real-IP, then to nothing', () => {
  assert.equal(clientIpFrom(h({ 'x-real-ip': '198.51.100.2' })), '198.51.100.2');
  assert.equal(clientIpFrom(h({})), '');
});

test('flags filled honeypots and instant submissions as bots', () => {
  assert.equal(looksLikeBot('http://spam', Date.now() - 10000), true);
  assert.equal(looksLikeBot('', Date.now() - 500), true);
  assert.equal(looksLikeBot('', 'abc'), true);
  assert.equal(looksLikeBot('', Date.now() - 5000), false);
});
