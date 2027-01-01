import data from './rules-json';
import type { RulesFiles } from './rules-data';

/** Only the bundled JSON crosses this type boundary; rules:validate checks it before builds. */
export const bundledRules = (data satisfies Record<keyof RulesFiles, unknown>) as RulesFiles;
