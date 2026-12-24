import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const load = (path) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
  return exports;
};
const { schoolTypeFamily, countByFamily } = load('src/lib/school-type-family.ts');
const { SCHOOL_TYPES } = load('src/data/schoolTypes.ts');

test('every school type has a family', () => {
  for (const type of SCHOOL_TYPES) {
    assert.ok(schoolTypeFamily(type), type);
  }
});
test('unknown types have no family', () => {
  assert.equal(schoolTypeFamily('constructor'), null);
});
test('family counts add up to the number of schools, largest first', () => {
  const rows = countByFamily(['Fen Lisesi', 'Anadolu Lisesi', 'Anadolu Lisesi', 'Sosyal Bilimler Lisesi', 'Anadolu Lisesi', 'Yeni Tür']);
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
    { label: 'Anadolu', count: 3 }, { label: 'Fen ve sosyal bilimler', count: 2 }, { label: 'Diğer', count: 1 },
  ]);
});
