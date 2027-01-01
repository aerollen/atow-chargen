import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { Award } from '../../../../rules-engine/experience';
import { Citation } from '../../../../rules-engine/rules-data';
import { RulesService } from '../../../../rules-engine/rules.service';
import { DefaultExp } from './default-exp';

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
    this.defaultExperience = new DefaultExp(this.rules).awards();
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
