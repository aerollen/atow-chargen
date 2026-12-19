import { Pipe, PipeTransform, inject } from '@angular/core';
import { Requirement } from '../rules-engine/rules-data';
import { RulesService } from '../rules-engine/rules.service';
import { requirementGroupLabel } from './reqs/requirements';

/** A requirement as text. With 'label' and 'operator', the two halves of a stat requirement. */
@Pipe({
  name: 'requirement',
  standalone: false
})
export class ReqPipe implements PipeTransform {
  private readonly rules = inject(RulesService);

  transform(requirement: Requirement, part?: 'label' | 'operator' | 'operatorSymbol' | 'operatorValue'): string {
    if ('Present' in requirement) {
      const presence = requirement.Present ? 'present' : 'absent';
      if (part === 'label') return this.label(requirement);
      if (part === 'operatorSymbol') return '';
      return part ? presence : this.label(requirement) + ' ' + presence;
    }
    if (part) {
      if ('Stat' in requirement || 'Sum' in requirement) {
        if (part === 'label') return this.label(requirement);
        if (part === 'operatorSymbol') return requirement.Op;
        if (part === 'operatorValue') return this.operatorValue(requirement);
        return this.operator(requirement);
      }
      return part === 'label' ? this.transform(requirement) : '';
    }
    if ('Not' in requirement) return `Not:\n${this.indent(this.transform(requirement.Not))}`;
    if ('And' in requirement) return `All of:\n${requirement.And.map(child => this.indent(this.transform(child))).join('\n')}`;
    if ('Or' in requirement) {
      return `${requirementGroupLabel(requirement)}\n${requirement.Or.map(child => this.indent(this.transform(child))).join('\n')}`;
    }
    if ('If' in requirement) {
      const list = (children: readonly Requirement[]) => children.map(child => this.transform(child)).join(' and ');
      const otherwise = requirement.Else?.length ? `; otherwise ${list(requirement.Else)}` : '';
      return `If ${list(requirement.If)}, then ${list(requirement.Then)}${otherwise}`;
    }
    if ('Tag' in requirement) {
      const label = this.rules.tags.label(requirement.Tag);
      if (requirement.Year) return `${label} (${requirement.Year} year)`;
      return requirement.Count && requirement.Count > 1 ? `${label} (${requirement.Count})` : label;
    }
    return `${this.label(requirement)} ${this.operator(requirement)}`;
  }

  private label(requirement: Requirement): string {
    if ('Sum' in requirement) return requirement.Sum.map(ref => this.rules.catalog.label(ref)).join(' + ');
    return 'Stat' in requirement ? this.rules.catalog.label(requirement) : '';
  }

  private operator(requirement: Requirement): string {
    if ('Sum' in requirement) return `${requirement.Op} ${this.operatorValue(requirement)}`;
    if (!('Stat' in requirement) || 'Present' in requirement) return '';
    return `${requirement.Op} ${this.operatorValue(requirement)}`;
  }

  private operatorValue(requirement: Extract<Requirement, { Op: unknown }>): string {
    return 'Level' in requirement ? `${requirement.Level}` : `${requirement.Exp} XP`;
  }

  private indent(value: string): string {
    return value.split('\n').map(line => `  ${line}`).join('\n');
  }
}
