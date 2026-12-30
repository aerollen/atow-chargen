import { Catalog, StatRef } from './catalog';
import { Award } from './experience';
import { Rules } from './rules';
import { Experience } from './rules-data';
import { TagId, TagRegistry } from './tags/tags';
import { XpLedger } from './xp';

/** FM:3085 p. 242: anti-Word of Blake Compulsion (-1 or -2 TP) without altering XP totals. */
export function antiBlakistEffect(catalog: Catalog, level: -1 | -2): { award: Award; freeXp: number } {
  const ref = { Stat: 'trait:compulsion' as const, Params: { trigger: 'Hate Word of Blake' } };
  const Quantity = catalog.xpAtLevel(ref, level) ?? level * 100;
  return { award: { ...ref, Quantity }, freeXp: Quantity };
}

/** FM:3085 p. 242: exchange Vehicle trait XP for an equivalent XP value in Citizenship and/or Property. */
export function exchangeVehicleTrait(awards: readonly Award[], toCitizenship: number, toProperty: number): Award[] {
  const vehicleXp = awards
    .filter(a => a.Stat === 'trait:vehicle' && a.Quantity > 0)
    .reduce((sum, a) => sum + a.Quantity, 0);
  if (toCitizenship < 0 || toProperty < 0 || toCitizenship + toProperty !== vehicleXp) {
    throw new Error(`Citizenship (${toCitizenship}) + Property (${toProperty}) must equal equivalent Vehicle XP (${vehicleXp})`);
  }
  const rest = awards.filter(a => a.Stat !== 'trait:vehicle');
  return [
    ...rest,
    ...(toCitizenship > 0 ? [{ Stat: 'trait:citizenship' as const, Quantity: toCitizenship }] : []),
    ...(toProperty > 0 ? [{ Stat: 'trait:property' as const, Quantity: toProperty }] : []),
  ];
}

/** ER:3145 p. 187: League characters taking Stage 1 Nobility also apply Reputation (-100 XP). */
export function leagueNobilityPenalty(tags: readonly TagId[]): Award[] {
  return tags.includes('affiliation:free-worlds-league') && tags.includes('module-1:nobility')
    ? [{ Stat: 'trait:reputation', Quantity: -100 }]
    : [];
}

/** ER:3145 p. 188: Inner Sphere Clan warrior-caste characters born in a Republic enclave pay 175 XP instead of 150 XP. */
export function republicEnclaveWarriorCost(
  rulesYear: number,
  tags: readonly TagId[],
  registry: TagRegistry,
  bornInRepublicEnclave: boolean,
): number {
  const isWarrior = tags.some(tag => registry.closure(tag).has('caste:warrior'));
  return rulesYear === 3145 && bornInRepublicEnclave && isWarrior ? 175 : 150;
}

const ELSTAR_CLANS = new Set<TagId>([
  'affiliation:clan-ghost-bear',
  'affiliation:clan-jade-falcon',
  'affiliation:clan-wolf',
]);

/** ER:3145 p. 188: Ghost Bear, Jade Falcon, and Wolf Trueborn born outside Republic enclaves after 3105 may be Elstars. */
export function isElstarEligible(
  birthYear: number,
  tags: readonly TagId[],
  bornInRepublicEnclave: boolean,
  ledger: XpLedger,
): boolean {
  return birthYear > 3105
    && !bornInRepublicEnclave
    && tags.some(tag => ELSTAR_CLANS.has(tag))
    && (ledger.level({ Stat: 'trait:trueborn' }) ?? 0) >= 2;
}

/** ER:3145 p. 188: additional 100 XP Elstar package and awards. */
export function elstarPackage(rules: Rules): { cost: number; experience: Experience[] } {
  const year3145 = rules.year(3145);
  const warriorSkills: StatRef[] = [];
  const seen = new Set<string>();
  for (const field of year3145 === undefined ? [] : rules.fields(year3145)) {
    if (!field.Id.startsWith('field:clan-') || field.Id === 'field:clan-basic-training') continue;
    for (const skill of field.Skills) {
      if (!('Stat' in skill)) continue;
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
