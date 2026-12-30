import { describe, expect, it } from 'vitest';
import { Rules } from './rules';
import { bundledRules } from './rules-files';
import { moduleFieldRequirements, separateFieldRebate } from '../chargen/stages/module-stage/module-stage.component';
import { validateRules } from './validate';
import { evaluate } from './evaluate';

describe('historical Clan Field prerequisites', () => {
  const rules = new Rules(bundledRules);

  // Core Master Fields List applies from the first bundled Sibko grant; ER:3062 bars ProtoMechs before 3060.
  it.each([2783, 2784, 2785, 3059, 3060, 3061])('resolves granted Fields at entry in %i', entry => {
    const year = rules.year(entry)!;
    const fields = rules.fields(year).filter(f => f.Id.startsWith('field:clan-'));
    expect(fields).toHaveLength(entry < 2784 ? 0 : entry < 3060 ? 5 : 6);
    const sibkos = rules.modules(year, 2).filter(m => m.Id.endsWith('-sibko'));
    for (const sibko of sibkos) {
      for (const grant of [...sibko.FieldAwards ?? [], ...sibko.Options.flatMap(o => o.FieldAwards ?? [])]) {
        if (!grant.Field.startsWith('field:clan-')) continue;
        const field = fields.find(f => f.Id === grant.Field);
        expect(field).toEqual(rules.grantedField(grant));
        expect(evaluate(field!.Prereq!, { registry: rules.tags, tags: [], known: 'all' })).toBe(false);
      }
    }
  });
});

describe('naval and specialist awards', () => {
  it.each([['freeborn', 200], ['trueborn', 150]] as const)('funds %s naval schooling from flexible XP', (kind, pool) => {
    const rules = new Rules(bundledRules);
    const module = rules.modules(rules.year(3076)!, 2).find(m => m.Id === `module-2:${kind}-sibko`)!;
    const base = module.Options.find(o => o.Id === 'aerospace')!;
    expect(base.DurationModifier ?? 0).toBe(0);
    for (const [ship, count] of [['dropship', 6], ['jumpship', 4], ['warship', 7]] as const) {
      const option = module.Options.find(o => o.Id === `aerospace-${ship}`)!;
      expect(option.DurationModifier).toBe(2);
      expect(option.Tags).toContain(`field:pilot-${ship}`);
      expect(rules.moduleFieldRebate(module, option)).toBe(rules.moduleFieldRebate(module, base));
      const entries = separateFieldRebate(option.Experience, option.FieldRebate!, false);
      expect(entries.find(e => 'Set' in e)?.Quantity).toBe(pool - 20 * count);
      expect(entries.slice(-count).map(e => e.Quantity)).toEqual(Array(count).fill(20));
      expect(option.Prereq).toMatchObject({ And: expect.arrayContaining([{ Stat: 'trait:rank', Op: '>=', Exp: 300, Strict: true }]) });
      const pilot = rules.grantedField(option.FieldAwards!.at(-1)!);
      const requirements = moduleFieldRequirements([pilot], option.Tags!, false, option.navalField);
      expect(requirements).toEqual([{ And: expect.arrayContaining([{ Stat: 'trait:tds', Op: '=', Level: 0 }]) }]);
      expect(requirements[0]).toMatchObject({ And: expect.not.arrayContaining([{ Tag: 'field:pilot-dropship' }]) });
    }
  });

  it.each([2870, 2871, 2872])('limits advanced Elemental training to eligible Clans after 2870 (%i)', year => {
    const rules = new Rules(bundledRules);
    const sibko = rules.modules(rules.year(year)!, 2).find(m => m.Id === 'module-2:trueborn-sibko')!;
    const branch = sibko.Options.find(o => o.Id === 'elemental-advanced');
    if (year === 2870) {
      expect(branch).toBeUndefined();
      return;
    }
    const allowed = (clan: `affiliation:${string}`) => evaluate(branch!.Prereq!, {
      registry: rules.tags, tags: [clan], known: 'all'
    });
    // Attribute and phenotype checks still need a ledger.
    expect(allowed('affiliation:clan-ghost-bear')).toBeUndefined();
    expect(allowed('affiliation:clan-hells-horses')).toBeUndefined();
    expect(allowed('affiliation:clan-snow-raven')).toBe(false);
  });

  it('backs every bundled module Field tag with an unconditional explicit Field award', () => {
    const findings: string[] = [];
    for (const module of bundledRules.modules.Modules) {
      for (const entity of [module, ...(module.Options ?? [])]) {
        for (const event of entity.Timeline) {
          const info = 'Add' in event ? event.Add : 'Set' in event ? event.Set : undefined;
          if (!info) continue;
          info.Tags?.filter(tag => tag.startsWith('field:')).forEach(tag => {
            if (!info.FieldAwards?.some(award => award.Field === tag)) findings.push(`${module.Id}/${entity.Id}: ${tag} has no explicit award`);
            if (info.Experience?.some(entry => entry.If)) findings.push(`${module.Id}/${entity.Id}: ${tag} has conditional rows`);
          });
        }
      }
    }
    expect(findings).toEqual([]);
  });

  it('derives Sibko awards from the shared field definition', () => {
    const files = structuredClone(bundledRules);
    const basic = files.fields.Fields.find(field => field.Id === 'field:clan-basic-training')!;
    const first = basic.Timeline[0];
    if (!('Add' in first)) throw new Error('missing field definition');
    first.Add.Skills.push({ Stat: 'skill:acting' });
    first.Add.Skills[0] = { Stat: 'skill:running' };
    const rules = new Rules(files);
    const module = rules.modules(rules.year(3076)!, 2).find(entry => entry.Id === 'module-2:freeborn-sibko')!;
    const cavalry = module.Options.find(option => option.Id === 'cavalry')!;
    expect(rules.moduleFieldRebate(module, cavalry)).toBe(92);
    expect(cavalry.FieldRebate).toBe(86); // legacy flexible amount is frozen
    expect(module.FieldAwards![0]).toMatchObject({ RebatePerSkill: 6 });
    expect(cavalry.FieldAwards![0]).toMatchObject({ RebatePerSkill: 10 });
    expect(module.Experience).toContainEqual({ Stat: 'skill:running', Quantity: 30 });
    expect(module.Experience).not.toContainEqual({ Stat: 'skill:martial-arts', Quantity: 30 });
  });
});

describe('Field definitions', () => {
  it('reports field awards that cannot be resolved', () => {
    const files = structuredClone(bundledRules);
    const module = files.modules.Modules.find(entry => entry.Id === 'module-2:freeborn-sibko')!;
    const first = module.Timeline[0];
    if (!('Add' in first)) throw new Error('missing module');
    first.Add.FieldAwards![0].RulesYear = 2783;
    expect(validateRules(new Rules(files)).join()).toContain('field:clan-basic-training');
  });

  it('defines the core Clan training fields and their source skills', () => {
    const rules = new Rules(bundledRules);
    const fields = rules.fields(rules.year(3076)!);
    const basic = fields.find(field => field.Id === 'field:clan-basic-training')!;
    const cavalry = fields.find(field => field.Id === 'field:clan-cavalry')!;
    const aerospace = fields.find(field => field.Id === 'field:clan-aerospace-warrior')!;
    const protomech = fields.find(field => field.Id === 'field:clan-protomech-warrior')!;
    expect(basic.Skills).toHaveLength(6);
    expect(cavalry.Skills).toHaveLength(5);
    expect(cavalry.Skills).toContainEqual({ Stat: 'skill:artillery' });
    expect(aerospace.Skills).toHaveLength(5);
    expect(protomech.Skills).toHaveLength(5);
  });

  it('includes Artillery and all five Cavalry field rebates', () => {
    const rules = new Rules(bundledRules);
    const sibko = rules.modules(rules.year(3076)!, 2).find(module => module.Id === 'module-2:freeborn-sibko')!;
    const cavalry = sibko.Options.find(option => option.Id === 'cavalry')!;
    expect(cavalry.Experience).toContainEqual({ Stat: 'skill:artillery', Quantity: 50 });
    expect(cavalry.Experience.find(entry => 'Set' in entry)?.Quantity).toBe(286);
  });

  it('records field identities for Sibko training branches', () => {
    const rules = new Rules(bundledRules);
    for (const id of ['module-2:freeborn-sibko', 'module-2:trueborn-sibko']) {
      const sibko = rules.modules(rules.year(3076)!, 2).find(module => module.Id === id)!;
      expect(sibko.NextStage).toBe(4);
      expect(sibko.Tags).toContain('field:clan-basic-training');
      expect(sibko.Options.find(option => option.Id === 'aerospace')!.Tags).toContain('field:clan-aerospace-warrior');
      expect(sibko.Options.find(option => option.Id === 'elemental')!.Tags).toContain('field:clan-elemental');
      expect(sibko.Options.find(option => option.Id === 'mechwarrior')!.Tags).toContain('field:clan-mechwarrior');
    }
  });

  it('applies shared field requirements while exempting freeborn phenotype only', () => {
    const rules = new Rules(bundledRules);
    const elemental = rules.fields(rules.year(3076)!).find(field => field.Id === 'field:clan-elemental')!;
    const freeborn = moduleFieldRequirements([elemental], ['field:clan-elemental'], true);
    const trueborn = moduleFieldRequirements([elemental], ['field:clan-elemental'], false);
    expect(JSON.stringify(freeborn)).not.toContain('trait:phenotype');
    expect(JSON.stringify(freeborn)).toContain('attribute:body');
    expect(JSON.stringify(trueborn)).toContain('trait:phenotype');
  });
});

describe('rebates and flexible awards', () => {
  it('keeps Infantry Basic Training distinct from Clan Basic Training', () => {
    const rules = new Rules(bundledRules);
    const infantry = rules.fields(rules.year(3076)!).find(field => field.Id === 'field:infantry')!;
    const requirement = moduleFieldRequirements([infantry], ['field:infantry'], true)[0];
    expect(evaluate(requirement, { registry: rules.tags, tags: ['field:clan-basic-training'], known: 'all' })).toBe(false);
    expect(evaluate(requirement, { registry: rules.tags, tags: ['field:basic-training'], known: 'all' })).toBe(true);
  });

  it('applies both Advanced Elemental attribute penalties (core p. 69)', () => {
    const rules = new Rules(bundledRules);
    const sibko = rules.modules(rules.year(3076)!, 2).find(m => m.Id === 'module-2:trueborn-sibko')!;
    const branch = sibko.Options.find(o => o.Id === 'elemental-advanced')!;
    expect(branch.Experience.slice(0, 2)).toEqual([
      { Stat: 'attribute:charisma', Quantity: -30 },
      { Stat: 'attribute:edge', Quantity: -30 }
    ]);
    expect(branch.Experience).not.toContainEqual(expect.objectContaining({ Stat: 'trait:toughness' }));
  });

  it('separates new rebates from flexible XP without altering legacy awards', () => {
    const rules = new Rules(bundledRules);
    const option = rules.modules(rules.year(3076)!, 2).find(m => m.Id === 'module-2:freeborn-sibko')!.Options.find(o => o.Id === 'cavalry')!;
    expect(option.FieldRebate).toBe(86);
    expect(separateFieldRebate(option.Experience, 86, false).find(entry => 'Set' in entry)?.Quantity).toBe(200);
    expect(separateFieldRebate(option.Experience, 86, true).find(entry => 'Set' in entry)?.Quantity).toBe(286);
  });

  it.each([
    ['freeborn-sibko', 'aerospace', 200], ['freeborn-sibko', 'cavalry', 200],
    ['freeborn-sibko', 'elemental', 100], ['freeborn-sibko', 'infantry-non-elemental', 150], ['freeborn-sibko', 'mechwarrior', 150],
    ['trueborn-sibko', 'aerospace', 150], ['trueborn-sibko', 'elemental', 150],
    ['trueborn-sibko', 'elemental-advanced', 50], ['trueborn-sibko', 'mechwarrior', 50],
    ['trueborn-sibko', 'protomech', 190], ['trueborn-sibko', 'protomech-advanced', 15]
  ])('preserves the source flexible pool for %s / %s', (module, optionId, flexible) => {
    const rules = new Rules(bundledRules);
    const parent = rules.modules(rules.year(3076)!, 2).find(m => m.Id === `module-2:${module}`)!;
    const choice = parent.Options.find(o => o.Id === optionId)!;
    expect(rules.moduleFieldRebate(parent, choice)).toBe(choice.FieldRebate);
    expect(separateFieldRebate(choice.Experience, choice.FieldRebate!, false).find(entry => 'Set' in entry)?.Quantity).toBe(flexible);
  });
});
