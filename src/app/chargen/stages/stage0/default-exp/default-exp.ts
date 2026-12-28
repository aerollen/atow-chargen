import { Award, toAward } from '../../../../rules-engine/experience';
import { Rules } from '../../../../rules-engine/rules';
import { AwardSource } from '../../../../utils/model';

/** Domain model for universal starting XP awards. */
export class DefaultExp implements AwardSource {
  constructor(private readonly rules: Rules) {}

  awards(): Award[] {
    return this.rules.files.defaults.Experience
      .map(entry => 'Stat' in entry ? toAward(this.rules.catalog, entry, entry.Quantity) : undefined)
      .filter((award): award is Award => award !== undefined);
  }
}
