import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { Award, toAward } from '../../../../rules-engine/experience';
import { Citation } from '../../../../rules-engine/rules-data';
import { RulesService } from '../../../../rules-engine/rules.service';

/** The experience every character starts with. */
@Component({
  selector: 'app-stage0-default-exp',
  templateUrl: './default-exp.component.html',
  styleUrls: ['./default-exp.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class DefaultExpComponent {
  @Input() additionalExperience = 0;
  @Input() automaticAward?: Award;

  readonly defaultExperienceCitation?: Citation;
  readonly defaultExperience: Award[];

    private readonly rules = inject(RulesService);

  constructor() {
    this.defaultExperienceCitation = this.rules.files.defaults.Citation;
    this.defaultExperience = this.rules.files.defaults.Experience.flatMap(entry => {
      if ('Or' in entry || 'Pick' in entry || 'Set' in entry) throw new Error('Default experience must name single stats');
      const award = toAward(this.rules.catalog, entry, entry.Quantity);
      if (!award) throw new Error(`Default experience '${entry.Stat}' leaves a parameter to choose`);
      return [award];
    });
  }

  get subtotal(): number {
    return this.defaultExperience.reduce((total, experience) => total + experience.Quantity, this.additionalExperience);
  }

  get displayedExperience(): Award[] {
    const award = this.automaticAward;
    if (!award) return this.defaultExperience;
    const key = this.rules.catalog.key(award);
    const index = this.defaultExperience.findIndex(item => this.rules.catalog.key(item) === key);
    if (index < 0) return [...this.defaultExperience, award];
    return this.defaultExperience.map((item, i) => i === index ? { ...item, Quantity: item.Quantity + award.Quantity } : item);
  }
}
