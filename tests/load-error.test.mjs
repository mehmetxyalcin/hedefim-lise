import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const load = (path) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, URLSearchParams });
  return exports;
};
const { isLoadError } = load('src/lib/load-error.ts');
const { schoolTitle, parsePageNumber, firstPagePath } = load('src/lib/page-metadata.ts');
const RUNTIME = 'https://hedefimlise.com/_next/static/chunks/webpack-ba26e4ac558c5044.js:1:144';
const PAGE = 'https://hedefimlise.com/_next/static/chunks/app/(site)/page-d36cd44541248242.js:1:2515';
const err = (name, message, stack) => ({ name, message, stack });

test('a module missing after a deploy counts as a load error in every browser', () => {
  assert.ok(isLoadError(err('TypeError', "Cannot read properties of undefined (reading 'call')", `TypeError: x\n    at s (${RUNTIME})\n    at 2280 (${PAGE})`)));
  assert.ok(isLoadError(err('TypeError', "undefined is not an object (evaluating 'e[r].call')", `s@${RUNTIME}\n@${PAGE}`)));
  assert.ok(isLoadError(err('TypeError', 'l[e] is not a function', `TypeError: x\n    at s (${RUNTIME})`)));
  assert.ok(isLoadError(err('ChunkLoadError', 'Loading chunk 12 failed', '')));
  assert.ok(isLoadError(err('TypeError', 'Failed to fetch', '')));
});
test('a bug in application code is not a load error', () => {
  assert.equal(isLoadError(err('TypeError', "Cannot read properties of undefined (reading 'call')", `TypeError: x\n    at f (${PAGE})\n    at s (${RUNTIME})`)), false);
  assert.equal(isLoadError(err('Error', 'boom', `Error: boom\n    at s (${RUNTIME})`)), false);
});
test('school titles carry the district unless the name already has it', () => {
  assert.equal(schoolTitle('Atatürk Anadolu Lisesi', 'Tarsus'), 'Atatürk Anadolu Lisesi, Tarsus');
  assert.equal(schoolTitle('Tarsus Fen Lisesi', 'Tarsus'), 'Tarsus Fen Lisesi');
  assert.equal(schoolTitle('SİLİFKE Fen Lisesi', 'Silifke'), 'SİLİFKE Fen Lisesi');
  assert.equal(schoolTitle('Fen Lisesi', null), 'Fen Lisesi');
});
test('page numbers that make no sense fall back to the first page', () => {
  for (const raw of [undefined, '', 'abc', '-1', '0', '2.5', '1e9', '99999999999']) assert.equal(parsePageNumber(raw), 1, String(raw));
  assert.equal(parsePageNumber('7'), 7);
});
test('going back to the first page keeps the filters', () => {
  assert.equal(firstPagePath('/okullar', { sayfa: '999' }), '/okullar');
  assert.equal(firstPagePath('/okullar', { sayfa: '9', ilce: 'Tarsus', tur: '', ara: 'fen' }), '/okullar?ilce=Tarsus&ara=fen');
});
