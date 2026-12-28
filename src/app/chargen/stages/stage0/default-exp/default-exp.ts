import { Award, toAward } from '../../../../rules-engine/experience';
import { Rules } from '../../../../rules-engine/rules';
import { AwardSource } from '../../../../utils/model';

/** Domain model for universal starting XP awards. */
export class DefaultExp implements AwardSource {
  constructor(private readonly rules: Rules) {}

  awards(): Award[] {
    return this.rules.files.defaults.Experience.flatMap(entry => {
      if ('Or' in entry || 'Pick' in entry || 'Set' in entry) throw new Error('Default experience must name single stats');
      const award = toAward(this.rules.catalog, entry, entry.Quantity);
      if (!award) throw new Error(`Default experience '${entry.Stat}' leaves a parameter to choose`);
      return [award];
    });
  }
}
