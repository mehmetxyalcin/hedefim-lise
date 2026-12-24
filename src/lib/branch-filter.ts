// Okullar sayfasındaki "Dal" filtresi.
//
// Aynı dal birden çok alanın altında ayrı kayıt olarak durur (sınavlı ve
// sınavsız alan, proje alanları) ve yazımı küçük farklar taşıyabilir
// ("Zabit Kâtipliği" / "Zabıt Kâtipliği"). Öğrenci için bunlar tek daldır;
// bu yüzden kayıtlar kimliğe göre değil katlanmış ada göre birleşir.

import { foldTurkish } from "./vocational-atlas";

export type BranchRow = {
  name: string;
  vocational_field_id: number;
  school_vocational_branches?: { school_id: number }[] | null;
};

export type BranchOption = {
  name: string;
  /** Dalın, okulu bulunan alanları. */
  fieldIds: number[];
};

// Dalı olmayan alanlara içe aktarmada verilen yer tutucu ad.
const NO_BRANCH = "dal yok";

/** Okulu olan dallar; en çok okulda geçen yazımla, Türkçe alfabetik sırada. */
export function branchOptions(rows: BranchRow[]): BranchOption[] {
  const groups = new Map<string, { fieldIds: Set<number>; spellings: Map<string, number> }>();
  for (const row of rows) {
    const key = foldTurkish(row.name);
    const count = row.school_vocational_branches?.length ?? 0;
    if (key === "" || key === NO_BRANCH || count === 0) continue;
    const group = groups.get(key) ?? { fieldIds: new Set<number>(), spellings: new Map<string, number>() };
    const name = row.name.trim();
    group.fieldIds.add(row.vocational_field_id);
    group.spellings.set(name, (group.spellings.get(name) ?? 0) + count);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ fieldIds, spellings }) => ({
      name: [...spellings].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"))[0][0],
      fieldIds: [...fieldIds],
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/** Dalı sunan okullar. Alan seçiliyse dal o alanın altında sunuluyor olmalıdır. */
export function schoolIdsForBranch(rows: BranchRow[], name: string, fieldId: number | null): number[] {
  const key = foldTurkish(name);
  const ids = new Set<number>();
  for (const row of rows) {
    if (foldTurkish(row.name) !== key) continue;
    if (fieldId !== null && row.vocational_field_id !== fieldId) continue;
    row.school_vocational_branches?.forEach((link) => ids.add(link.school_id));
  }
  return [...ids];
}

/** Seçili alanın dalları; alan seçili değilse hepsi. */
export function branchesOfField(options: BranchOption[], alan: string): BranchOption[] {
  return alan === "" ? options : options.filter((o) => o.fieldIds.includes(Number(alan)));
}
