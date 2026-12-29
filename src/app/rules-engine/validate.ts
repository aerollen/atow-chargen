import { isResolved, StatRef } from './catalog';
import { ArchetypeId, Citation, Experience, FieldSkill, ModuleFieldAward, OptionEntry, Requirement, TimelineEntity } from './rules-data';
import { Rules } from './rules';
import { REQUIRED_KEYS } from './schema';
import { TagId } from './tags/tags';
import { checkTimeline, eventInfo } from './timeline';
import { impossibleBounds, resolvePhenotype } from './phenotypes';
import { evaluate } from './evaluate';
import { matches } from './xp';
import { expandExperience } from './experience';

/**
 * Every problem in the rule data that a person editing the files could make:
 * unknown stats, parameters, tags, books, archetypes, fields or parents, and
 * malformed timelines. An empty list means the data is consistent.
 */
export function validateRules(rules: Rules): string[] {
  const problems: string[] = [...rules.catalog.check(), ...rules.tags.validate()];
  const files = rules.files;
  const bindings = new Set((files.catalog.Bindings ?? []).map(binding => binding.Id));
  const kinds = new Set(files.catalog.Kinds.map(kind => kind.Id));
  const levels = new Set(files.schools.Levels.map(level => level.Id));
  const fieldIds = new Set(files.fields.Fields.map(field => field.Id));
  const fieldAwards = (awards: ModuleFieldAward[] | undefined, entries: Experience[] | undefined, where: string) => {
    for (const award of awards ?? []) {
      const year = rules.year(award.RulesYear);
      if (year === undefined || !rules.fields(year).some(field => field.Id === award.Field))
        problems.push(`${where}: field '${award.Field}' is unavailable in ${award.RulesYear}`);
      if (entries && award.InsertAt > entries.length)
        problems.push(`${where}: field '${award.Field}' insertion exceeds the experience list`);
    }
  };
  const affiliationIds = new Set(files.affiliations.Affiliations.map(affiliation => affiliation.Id));
  const books = new Set(files.books.Books.map(book => book.Id));

  const stat = (ref: StatRef, where: string) => problems.push(...rules.catalog.validate(ref, where));
  const tag = (id: TagId, where: string) => {
    if (!rules.tags.has(id)) problems.push(`${where}: unknown tag '${id}'`);
  };
  const option = (entry: OptionEntry, where: string) => {
    if ('AnyOf' in entry) {
      if (!kinds.has(entry.AnyOf)) problems.push(`${where}: AnyOf names unknown kind '${entry.AnyOf}'`);
      entry.Exclude?.forEach(id => {
        if (!rules.catalog.stat(id) || !id.startsWith(`${entry.AnyOf}:`)) problems.push(`${where}: excluded stat '${id}' is not a ${entry.AnyOf}`);
      });
    } else stat(entry, where);
  };
  const requirement = (req: Requirement, where: string): void => {
    if ('And' in req) return req.And.forEach(child => requirement(child, where));
    if ('Or' in req) {
      if (req.Count !== undefined && (req.Count < 1 || req.Count > req.Or.length)) {
        problems.push(`${where}: Or needs ${req.Count} of ${req.Or.length} options`);
      }
      return req.Or.forEach(child => requirement(child, where));
    }
    if ('Not' in req) return requirement(req.Not, where);
    if ('If' in req) return [...req.If, ...req.Then, ...(req.Else ?? [])].forEach(child => requirement(child, where));
    if ('Tag' in req) {
      if (req.Count !== undefined && req.Count < 1) problems.push(`${where}: tag count must be at least 1`);
      if (req.Year && rules.tags.inYear(req.Tag, 0) === undefined) problems.push(`${where}: year-based tag '${req.Tag}' has no year ranges`);
      return tag(req.Tag, where);
    }
    if ('Sum' in req) return req.Sum.forEach(ref => stat(ref, where));
    stat(req, where);
  };
  const experience = (entries: readonly Experience[], where: string) => entries.forEach(entry => {
    if ('Or' in entry) entry.Or.forEach(ref => stat(ref, where));
    else if ('Pick' in entry) entry.Pick.Options.forEach(o => option(o, where));
    else if ('Set' in entry) {
      entry.Set.Options.forEach(o => option(o, where));
      for (const limit of entry.Set.GroupLimits ?? []) {
        if (!kinds.has(limit.Kind)) problems.push(`${where}: group limit names unknown kind '${limit.Kind}'`);
        if (limit.Limit < 0) problems.push(`${where}: group limit must be nonnegative`);
      }
    }
    else stat(entry, where);
    if (entry.If) requirement(entry.If, where);
  });
  const fieldSkills = (entries: readonly FieldSkill[], where: string) => entries.forEach(entry => {
    if ('Or' in entry) entry.Or.forEach(ref => stat(ref, where));
    else if ('Pick' in entry) entry.Pick.Options.forEach(o => option(o, where));
    else stat(entry, where);
  });
  const citation = (value: Citation | undefined, where: string) => {
    if (value && !books.has(value.Book)) problems.push(`${where}: unknown book '${value.Book}'`);
  };
  /** Checks shared by every kind of choice, for each event that sets them. */
  const choice = (info: Partial<{
    Tags: TagId[], Prereq: Requirement, Citation: Citation, ArchetypeScore: Partial<Record<ArchetypeId, number>>,
    Experience: Experience[], Bindings: Record<string, string>
  }>, where: string) => {
    info.Tags?.forEach(id => tag(id, where));
    if (info.Prereq) requirement(info.Prereq, where);
    citation(info.Citation, where);
    Object.keys(info.ArchetypeScore ?? {}).forEach(id => {
      if (!rules.archetype(id)) problems.push(`${where}: unknown archetype '${id}'`);
    });
    if (info.Experience) experience(info.Experience, where);
    Object.keys(info.Bindings ?? {}).forEach(id => {
      if (!bindings.has(id)) problems.push(`${where}: unknown binding '${id}'`);
    });
  };
  const sets = <T extends object>(entity: { Timeline: TimelineEntity<T>['Timeline'] }) =>
    entity.Timeline.flatMap(event => { const set = eventInfo(event); return set ? [{ from: event.From, set }] : []; });

  const overlaySets = files.affiliations.OverlaySets ?? [];
  for (const set of overlaySets) {
    if (overlaySets.filter(other => other.Id === set.Id).length > 1) problems.push(`Duplicate overlay set '${set.Id}'`);
    set.Overlays.forEach(overlay => choice(overlay, `overlay set ${set.Id} / ${overlay.Id}`));
  }
  for (const sub of files.affiliations.Subaffiliations) for (const { set } of sets(sub)) {
    if (set.OverlaySet && !overlaySets.some(entry => entry.Id === set.OverlaySet)) problems.push(`${sub.Id}: unknown overlay set '${set.OverlaySet}'`);
    for (const ref of set.AdditionalOverlaySets ?? []) {
      const id = typeof ref === 'string' ? ref : ref.Id;
      if (!overlaySets.some(entry => entry.Id === id)) problems.push(`${sub.Id}: unknown overlay set '${id}'`);
      if (typeof ref !== 'string') {
        if (ref.From > ref.Through) problems.push(`${sub.Id}: invalid campaign range for '${id}'`);
        requirement(ref.Prereq, sub.Id);
      }
    }
  }

  const ids = new Set<string>();
  const unique = (id: string) => {
    if (ids.has(id)) problems.push(`${id}: id is used twice`);
    ids.add(id);
  };

  const phenotypeRules = files.catalog.Phenotypes;
  if (phenotypeRules) {
    if (!phenotypeRules.Entities.some(entity => entity.Id === `phenotype:${phenotypeRules.Default}` || entity.Id === phenotypeRules.Default)) problems.push('Missing default phenotype definition');
    const birthRequirement = (req: Requirement, where: string) => {
      requirement(req, where);
      const inspect = (node: Requirement): void => {
        if ('Tag' in node && node.Year && node.Year !== 'birth') problems.push(`${where}: birth conditions must use the birth year`);
        if ('Sum' in node || 'Stat' in node && (!node.Stat.startsWith('trait:') || node.Stat === phenotypeRules.Selection.Stat)) problems.push(`${where}: birth conditions must not depend on adjusted stats`);
        if ('Stat' in node && !isResolved(node)) problems.push(where + ': birth conditions need concrete trait instances');
        if ('And' in node) node.And.forEach(inspect);
        if ('Or' in node) node.Or.forEach(inspect);
        if ('Not' in node) inspect(node.Not);
        if ('If' in node) [...node.If, ...node.Then, ...(node.Else ?? [])].forEach(inspect);
      };
      inspect(req);
    };
    for (const entity of phenotypeRules.Entities) {
      unique(entity.Id);
      problems.push(...checkTimeline(entity.Timeline, ['Label', 'Attributes'], entity.Id));
      for (const { from, set } of sets(entity)) {
        citation(set.Citation, entity.Id);
        for (const bonus of set.BonusTraits ?? []) {
          stat(bonus, entity.Id);
          if (!bonus.Stat.startsWith('trait:') || !isResolved(bonus) || rules.catalog.validLevels(bonus)?.length !== 1) problems.push(`${entity.Id}: bonus trait must be a concrete, fixed-level trait`);
        }
        if (set.FieldAptitudeField && !fieldIds.has(set.FieldAptitudeField as TagId)) problems.push(`${entity.Id}: unknown aptitude field '${set.FieldAptitudeField}'`);
        if (set.Eligibility) birthRequirement(set.Eligibility, entity.Id);
        const variants = set.Variants ?? [];
        variants.forEach(variant => birthRequirement(variant.When, entity.Id));
        // Sample each expression's finite decision boundaries; evaluate with the shared evaluator.
        const tags = new Map<TagId, number>();
        const stats = new Map<string, { ref: StatRef, values: Set<number> }>();
        const collect = (req: Requirement): void => {
          if ('Tag' in req) tags.set(req.Tag, Math.max(tags.get(req.Tag) ?? 1, req.Count ?? 1));
          if ('Stat' in req) {
            const key = rules.catalog.key(req);
            const axis = stats.get(key) ?? { ref: req, values: new Set([0]) };
            const levels = rules.catalog.validLevels(req) ?? [];
            const boundary = 'Exp' in req ? req.Exp : 'Level' in req ? rules.catalog.xpAtLevel(req, req.Level) : undefined;
            for (const value of [...levels.map(level => rules.catalog.xpAtLevel(req, level)), boundary]) {
              if (value !== undefined) [value - 1, value, value + 1].forEach(xp => axis.values.add(xp));
            }
            stats.set(key, axis);
          }
          if ('And' in req) req.And.forEach(collect);
          if ('Or' in req) req.Or.forEach(collect);
          if ('Not' in req) collect(req.Not);
          if ('If' in req) [...req.If, ...req.Then, ...(req.Else ?? [])].forEach(collect);
        };
        variants.forEach(variant => collect(variant.When));
        const facts = [...tags];
        const axes = [...stats.values()];
        let overlap = false;
        const inspectStats = (index: number, held: TagId[], assignments: { ref: StatRef, xp: number }[]): void => {
          if (overlap) return;
          if (index < axes.length) {
            const axis = axes[index];
            inspectStats(index + 1, held, assignments); // Presence and an explicit zero purchase differ.
            for (const xp of axis.values) inspectStats(index + 1, held, [...assignments, { ref: axis.ref, xp }]);
            return;
          }
          const context = { registry: rules.tags, tags: held, known: 'all' as const,
            stats: { catalog: rules.catalog, totals: (ref: StatRef) => assignments.filter(entry => matches(ref, entry.ref)).map(entry => entry.xp) } };
          if (variants.filter(variant => evaluate(variant.When, context) === true).length > 1) overlap = true;
        };
        const inspect = (index: number, held: TagId[]): void => {
          if (overlap) return;
          if (index < facts.length) {
            const [tag, count] = facts[index];
            for (let n = 0; n <= count; n++) inspect(index + 1, [...held, ...Array<TagId>(n).fill(tag)]);
            return;
          }
          const counts = rules.tags.count(held);
          if (rules.tags.exclusiveGroups.some(group => group.Tags.filter(tag => counts.has(tag)).length > 1)) return;
          inspectStats(0, held, []);
        };
        inspect(0, []);
        if (overlap) problems.push(`${entity.Id} (${from}): overlapping birth variants`);
        problems.push(...resolvePhenotype(rules.catalog, entity.Id, { year: from, context: { registry: rules.tags, tags: [], known: 'all' } }).problems.filter(problem => !problem.includes('not eligible') && !problem.includes('eligibility unresolved') && !problem.includes('bonus rules unverified')));
        for (const variant of variants) {
          for (const [id, bounds] of Object.entries(variant.Attributes)) {
            if (!rules.catalog.statsOfKind('attribute').some(stat => stat.Id === id)) problems.push(`${entity.Id}: invalid attribute '${id}'`);
            if (bounds && impossibleBounds(bounds)) problems.push(`${entity.Id}: impossible bounds for ${id}`);
          }
        }
      }
    }
    for (const definition of files.catalog.Stats) for (const effect of definition.AttributeEffects ?? []) {
      citation(effect.Citation, definition.Id);
      requirement(effect.When, definition.Id);
      if (typeof effect.Attribute === 'string') {
        if (!rules.catalog.statsOfKind('attribute').some(stat => stat.Id === effect.Attribute)) problems.push(`${definition.Id}: invalid attribute effect target`);
      } else {
        const domain = rules.catalog.param(definition.Id, effect.Attribute.Param);
        if (!domain || !('Ref' in domain) || domain.Ref !== 'attribute') problems.push(definition.Id + ': attribute effect requires an attribute parameter');
      }
    }
  }

  for (const entity of files.affiliations.Affiliations) {
    unique(entity.Id);
    problems.push(...checkTimeline(entity.Timeline, REQUIRED_KEYS.affiliation, entity.Id));
    for (const { from, set } of sets(entity)) {
      const where = `${entity.Id} (${from})`;
      choice(set, where);
      set.FlexibleExperience?.Options.forEach(ref => stat(ref, where));
      [set.PrimaryLanguage, ...(set.AdditionalPrimaryLanguages ?? []), set.Protocol, ...(set.SecondaryLanguages ?? [])].forEach(ref => ref && stat(ref, where));
    }
  }
  for (const entity of files.affiliations.Subaffiliations) {
    unique(entity.Id);
    if (!affiliationIds.has(entity.Parent)) problems.push(`${entity.Id}: unknown parent '${entity.Parent}'`);
    problems.push(...checkTimeline(entity.Timeline, REQUIRED_KEYS.subaffiliation, entity.Id));
    for (const { from, set } of sets(entity)) {
      const where = `${entity.Id} (${from})`;
      choice(set, where);
      set.FlexibleExperience?.Options.forEach(ref => stat(ref, where));
      set.Overlays?.forEach(overlay => choice(overlay, `${where} / ${overlay.Id}`));
      set.SecondaryLanguages?.forEach(option => { stat(option.Language, where); if (option.Prereq) requirement(option.Prereq, where); });
    }
  }
  for (const entity of files.modules.Modules) {
    unique(entity.Id);
    problems.push(...checkTimeline(entity.Timeline, REQUIRED_KEYS.module, entity.Id));
    for (const { from, set } of sets(entity)) {
      const Experience = set.Experience && expandExperience(set.Experience);
      choice({ ...set, Experience }, `${entity.Id} (${from})`);
      if (set.CampaignAdjustment) {
        const where = `${entity.Id} (${from}) campaign adjustment`;
        requirement({ Tag: set.CampaignAdjustment.Tag, Year: 'campaign' }, where);
        choice(set.CampaignAdjustment, where);
      }
      fieldAwards(set.FieldAwards, Experience, `${entity.Id} (${from})`);
    }
    const optionIds = new Set<string>();
    for (const option of entity.Options ?? []) {
      const where = `${entity.Id} / ${option.Id}`;
      if (optionIds.has(option.Id)) problems.push(`${where}: option id is used twice`);
      optionIds.add(option.Id);
      problems.push(...checkTimeline(option.Timeline, REQUIRED_KEYS.moduleOption, where));
      for (const { from, set } of sets(option)) {
        choice(set, `${where} (${from})`);
        fieldAwards(set.FieldAwards, set.Experience, `${where} (${from})`);
      }
    }
    for (const offer of entity.AlsoOffered ?? []) {
      if (offer.When) requirement(offer.When, `${entity.Id} offered in stage ${offer.Stage}`);
    }
  }
  for (const entity of files.fields.Fields) {
    unique(entity.Id);
    problems.push(...checkTimeline(entity.Timeline, REQUIRED_KEYS.field, entity.Id));
    for (const { from, set } of sets(entity)) {
      const where = `${entity.Id} (${from})`;
      choice(set, where);
      if (set.Skills) fieldSkills(set.Skills, where);
    }
  }
  for (const entity of files.schools.Schools) {
    unique(entity.Id);
    problems.push(...checkTimeline(entity.Timeline, REQUIRED_KEYS.school, entity.Id));
    for (const { from, set } of sets(entity)) {
      const where = `${entity.Id} (${from})`;
      choice({ ...set, Experience: set.Experience && expandExperience(set.Experience) }, where);
      for (const [level, entry] of Object.entries(set.Levels ?? {})) {
        if (!levels.has(level)) problems.push(`${where}: unknown level '${level}'`);
        entry.Fields.forEach(id => {
          if (!fieldIds.has(id)) problems.push(`${where}: unknown field '${id}'`);
        });
      }
    }
  }

  citation(files.affiliations.Change.Citation, 'affiliation change');
  citation(files.schools.Citation, 'schools');
  for (const level of files.schools.Levels) {
    if (level.Requires !== undefined && !levels.has(level.Requires)) {
      problems.push(`level '${level.Id}': requires unknown level '${level.Requires}'`);
    }
  }
  if (!files.schools.Levels.some(level => level.First)) problems.push('schools: no level is marked First');
  experience(files.defaults.Experience, 'defaults');
  if (files.defaults.Prereq) requirement(files.defaults.Prereq, 'defaults');
  citation(files.defaults.Citation, 'defaults');
  citation(files.lifeEvents.Citation, 'life events');
  const rolls = files.lifeEvents.Outcomes.map(outcome => outcome.Roll);
  if (new Set(rolls).size !== rolls.length) problems.push('life events: an outcome roll is listed twice');
  for (const outcome of files.lifeEvents.Outcomes) {
    outcome.Restricted?.Kinds.forEach(kind => {
      if (!kinds.has(kind)) problems.push(`life event outcome ${outcome.Roll}: unknown kind '${kind}'`);
    });
  }
  for (const entry of files.lifeEvents.Modifiers) {
    entry.Rules.forEach(rule => {
      if ('When' in rule) requirement(rule.When, `life-event modifier '${rule.Label}' (${entry.From})`);
    });
  }
  for (const definition of files.tags.Tags) {
    // Field category implications augment an existing field entity; they do not redefine it.
    const fieldCategory = definition.Id.startsWith('field:') && fieldIds.has(definition.Id) && !!definition.Implies?.length;
    if (ids.has(definition.Id) && !fieldCategory) problems.push(`${definition.Id}: defined in tags.json and as an entity`);
  }
  return problems;
}

