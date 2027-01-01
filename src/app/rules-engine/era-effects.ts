import { Catalog, StatRef } from './catalog';
import { Award, fieldSkillOptions } from './experience';
import type { Rules, Subaffiliation } from './rules';
import { AffiliationOverlay, Experience } from './rules-data';
import { TagId, TagRegistry } from './tags/tags';

/** FM:3085 p. 242: anti-Word of Blake Compulsion (-1 or -2 TP) without altering XP totals. */
export function antiBlakistEffect(catalog: Catalog, level: -1 | -2): { award: Award; freeXp: number } {
  const ref = { Stat: 'trait:compulsion' as const, Params: { trigger: 'Hate Word of Blake' } };
  const Quantity = catalog.xpAtLevel(ref, level) ?? level * 100;
  return { award: { ...ref, Quantity }, freeXp: Quantity };
}

/** FM:3085 p. 242: exchange one selected vehicle’s net Vehicle Level XP for Citizenship and/or Property. */
export function exchangeVehicleTrait(awards: readonly Award[], toCitizenship: number, toProperty: number): Award[] {
  const vehicleXp = awards
    .filter(a => a.Stat === 'trait:vehicle-level')
    .reduce((sum, a) => sum + a.Quantity, 0);
  if (vehicleXp <= 0 || toCitizenship < 0 || toProperty < 0 || toCitizenship + toProperty !== vehicleXp) {
    throw new Error(`Citizenship (${toCitizenship}) + Property (${toProperty}) must equal equivalent Vehicle XP (${vehicleXp})`);
  }
  const rest = awards.filter(a => a.Stat !== 'trait:vehicle-level');
  return [
    ...rest,
    ...(toCitizenship > 0 ? [{ Stat: 'trait:citizenship' as const, Quantity: toCitizenship }] : []),
    ...(toProperty > 0 ? [{ Stat: 'trait:property' as const, Quantity: toProperty }] : []),
  ];
}

/** ER:3145 pp. 184, 188: enclave warriors keep the Clan origin and its eligible warrior sub-castes. */
export function enclaveWarriorOrigin(origin: Subaffiliation, bonus: AffiliationOverlay, registry: TagRegistry): Subaffiliation[] {
  const warriors = origin.Overlays?.filter(caste => registry.closure(caste.Id).has('caste:warrior'));
  if (!warriors?.length) return [];
  return [{
    ...origin, Id: `${origin.Id}-republic-enclave`, Label: `${origin.Label} — ${bonus.Label}`,
    Tags: [origin.Id, ...(origin.Tags ?? []), bonus.Id], Overlays: warriors,
    Cost: 175,
    Experience: [...origin.Experience, ...bonus.Experience], Citation: bonus.Citation
  }];
}

/** ER:3145 p. 189: eligible non-enclave births may take Elstar; Trueborn is due by completion. */
export function elstarOrigin(rules: Rules, origin: Subaffiliation, cost: number, birth: number): Subaffiliation[] {
  if (birth <= 3105 || !['subaffiliation:clan-jade-falcon', 'subaffiliation:clan-wolf',
    'subaffiliation:ghost-bear-clansman'].includes(origin.Id)) return [];
  const pkg = elstarPackage(rules);
  return [{
    ...origin, Id: `${origin.Id}-elstar`, Label: `${origin.Label} — Elstar`,
    Tags: [origin.Id, ...(origin.Tags ?? []), 'origin:elstar'], Cost: (origin.Cost ?? cost) + pkg.cost,
    Prereq: { Strict: true, And: [...(origin.Prereq ? [origin.Prereq] : []), { Stat: 'trait:trueborn', Op: '>=', Level: 2 }] },
    Experience: [...origin.Experience, ...pkg.experience],
    Citation: { Book: 'book:era-report-3145', Page: 189, Notes: [
      'Outside Republic enclaves only. Choose different Attributes and three Skills from your Clan Warrior Field.'
    ] }
  }];
}

/** ER:3145 p. 189: additional 100 XP Elstar package. */
export function elstarPackage(rules: Rules): { cost: number; experience: Experience[] } {
  const year3145 = rules.year(3145);
  const warriorSkills: StatRef[] = [];
  const seen = new Set<string>();
  for (const field of year3145 === undefined ? [] : rules.fields(year3145)) {
    if (!field.Id.startsWith('field:clan-') || field.Id === 'field:clan-basic-training') continue;
    for (const skill of fieldSkillOptions(field.Skills, {})) {
      const key = JSON.stringify(skill);
      if (!seen.has(key)) {
        seen.add(key);
        warriorSkills.push(skill);
      }
    }
  }
  return {
    cost: 100,
    experience: [
      { Pick: { Count: 1, Options: [{ AnyOf: 'attribute' }] }, Quantity: 100 },
      { Pick: { Count: 1, Options: [{ AnyOf: 'attribute' }] }, Quantity: -50 },
      { Stat: 'trait:reputation', Quantity: 100 },
      { Stat: 'trait:unattractive', Quantity: -50 },
      { Or: [{ Stat: 'trait:enemy' }, { Stat: 'trait:dark-secret' }], Quantity: -100 },
      { Pick: { Count: 3, Options: warriorSkills }, Quantity: 25 },
      { Pick: { Count: 1, Options: [{ AnyOf: 'attribute' }, { AnyOf: 'trait' }, { AnyOf: 'skill' }] }, Quantity: 25 },
    ],
  };
}
