import { Component, Input } from '@angular/core';
import { Experience, Requirement, StatRequirement, SumRequirement, TagRequirement } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { requirementsForDisplay } from '../../../utils/reqs/requirements';
import { inject } from '@angular/core';
import { Award } from '../../../rules-engine/experience';

type ReqType = 'Stat' | 'Sum' | 'And' | 'Or' | 'Not' | 'If' | 'Tag';
type ReqByType<K extends ReqType> = Extract<Requirement, Record<K, unknown>>;
type Opt<R = boolean> = {
  [K in ReqType]?: (req: ReqByType<K>) => R;
};

const REQ_TYPES: readonly ReqType[] = ['Stat', 'Sum', 'Tag', 'And', 'Or', 'Not', 'If'];

function tryMatch<K extends ReqType, R>(
  req: Requirement,
  opt: Opt<R>,
  key: K
): { matched: true; value: R } | { matched: false } {
  const func = opt[key];
  if (func && key in req) {
    return { matched: true, value: func(req as ReqByType<K>) };
  }
  return { matched: false };
}

function matchReqs<R>(req: Requirement, opt: Opt<R>, fallback: R): R {
  for (const key of REQ_TYPES) {
    const result = tryMatch(req, opt, key);
    if (result.matched) {
      return result.value;
    }
  }
  return fallback;
}

function anyReqMatches(
  req: Requirement,
  leafOpt: Opt<boolean>,
  ifOpt?: (req: ReqByType<'If'>) => boolean
): boolean {
  const check = (node: Requirement): boolean =>
    matchReqs(
      node,
      {
        ...leafOpt,
        And: (r) => r.And.some(check),
        Or: (r) => r.Or.some(check),
        Not: (r) => check(r.Not),
        If: ifOpt ?? ((r) => r.Then.some(check) || (r.Else?.some(check) ?? false)),
      },
      false
    );

  return check(req);
}

function hasStatKind(req: Requirement, kind: string): boolean {
  return anyReqMatches(req, {
    Stat: (r) => ciEquals(r.Stat.split(':')[0], kind),
    Sum: (r) => r.Sum.some((s) => ciEquals(s.Stat.split(':')[0], kind)),
  });
}

@Component({
  selector: 'app-wrap-up-step',
  styleUrl: './wrap-up-step.component.scss',
  templateUrl: './wrap-up-step.component.html',
  standalone: false
})
/* So this isn't exactly a life stage its more wraping up details about the character to be ready to commit to a game */
export class WrapUpStepComponent {
  @Input({ required: true }) Reqs!: Requirement[];
  @Input({ required: true }) Exps!: Award[];

  private readonly rules = inject(RulesService);

  private get ReqsForDisplay(): Requirement[] {
    return requirementsForDisplay(this.rules.catalog, this.Reqs);
  }

  readonly isAttReq = (req: Requirement): boolean => hasStatKind(req, 'Attribute');
  readonly isSkillReq = (req: Requirement): boolean => hasStatKind(req, 'Skill');
  readonly isTraitReq = (req: Requirement): boolean => hasStatKind(req, 'Trait');

  get AttReqs(): Requirement[] {
    return this.ReqsForDisplay.filter(this.isAttReq);
  }

  get SkillReqs(): Requirement[] {
    return this.ReqsForDisplay.filter(this.isSkillReq);
  }

  get TraitReqs(): Requirement[] {
    return this.ReqsForDisplay.filter(this.isTraitReq);
  }

  get AttExps(): Award[] {
    return this.Exps.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Attribute'));
  }

  get SkillExps(): Award[] {
    return this.Exps.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Skill'));
  }

  get TraitExps(): Award[] {
    return this.Exps.filter((exp): exp is Award => ciEquals(exp.Stat.split(':')[0], 'Trait'));
  }
}

function ciEquals(a: string, b: string): boolean {
  return typeof a === 'string' && typeof b === 'string'
    ? a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
    : a === b;
}