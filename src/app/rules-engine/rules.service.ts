import { Injectable, InjectionToken } from '@angular/core';
import { Rules } from './rules';
import { bundledRules } from './rules-files';

/** Character-local campaign selection for nested XP pickers. */
export const GOLDEN_CENTURY = new InjectionToken<() => boolean>('Golden Century campaign');

/** The app-wide rule data. */
@Injectable({
  providedIn: 'root'
})
export class RulesService extends Rules {
  constructor() {
    super(bundledRules);
  }
}
