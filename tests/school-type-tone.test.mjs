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
const { schoolTypeFamily, schoolTypeChip, countByFamily } = load('src/lib/school-type-tone.ts');
const { SCHOOL_TYPES } = load('src/data/schoolTypes.ts');

const luminance = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

test('every school type has a family and a readable chip', () => {
  for (const type of SCHOOL_TYPES) {
    assert.ok(schoolTypeFamily(type), type);
    const [bg, fg] = [...schoolTypeChip(type).matchAll(/#([0-9a-f]{6})/g)].map((m) => luminance(m[1]));
    assert.ok((bg + 0.05) / (fg + 0.05) >= 4.5, type);
  }
});
test('unknown types stay neutral', () => {
  assert.equal(schoolTypeFamily('constructor'), null);
  assert.match(schoolTypeChip('Yeni Tür'), /slate/);
});
test('family counts add up to the number of schools, largest first', () => {
  const rows = countByFamily(['Fen Lisesi', 'Anadolu Lisesi', 'Anadolu Lisesi', 'Sosyal Bilimler Lisesi', 'Anadolu Lisesi', 'Yeni Tür']);
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
    { label: 'Anadolu', count: 3 }, { label: 'Fen ve sosyal bilimler', count: 2 }, { label: 'Diğer', count: 1 },
  ]);
});
