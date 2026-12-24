import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const load = (file, require) => {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, require },
  );
  return exports;
};
const atlas = load('src/lib/vocational-atlas.ts');
const { branchOptions, schoolIdsForBranch, branchesOfField } = load('src/lib/branch-filter.ts', () => atlas);
const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

const row = (name, field, ...schools) => ({
  name,
  vocational_field_id: field,
  school_vocational_branches: schools.map((school_id) => ({ school_id })),
});
const rows = [
  row('Yazılım Geliştirme', 1, 10, 11),
  row('Yazılım Geliştirme', 40, 11, 12),
  row('Zabit Kâtipliği', 25, 20),
  row('Zabıt Kâtipliği', 43, 21, 22),
  row('Çelik Konstrüksiyon', 19, 30),
  row('Dal Yok', 41, 40),
  row('Web Programcılığı', 1),
];

test('merges a branch across fields, keeps the commonest spelling, sorts in Turkish', () => {
  eq(branchOptions(rows), [
    { name: 'Çelik Konstrüksiyon', fieldIds: [19] },
    { name: 'Yazılım Geliştirme', fieldIds: [1, 40] },
    { name: 'Zabıt Kâtipliği', fieldIds: [25, 43] },
  ]);
});

test('finds each school once across fields and spellings', () => {
  eq(schoolIdsForBranch(rows, 'Yazılım Geliştirme', null), [10, 11, 12]);
  eq(schoolIdsForBranch(rows, 'zabıt kâtipliği', null), [20, 21, 22]);
});

test('limits schools to the selected field', () => {
  eq(schoolIdsForBranch(rows, 'Yazılım Geliştirme', 40), [11, 12]);
  eq(schoolIdsForBranch(rows, 'Yazılım Geliştirme', 19), []);
  eq(schoolIdsForBranch(rows, 'Olmayan Dal', null), []);
});

test('narrows the options to the selected field', () => {
  const options = branchOptions(rows);
  assert.equal(branchesOfField(options, '').length, 3);
  eq(branchesOfField(options, '40').map((o) => o.name), ['Yazılım Geliştirme']);
});
