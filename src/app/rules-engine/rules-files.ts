import affiliations from '../../rules/affiliations.json';
import archetypes from '../../rules/archetypes.json';
import books from '../../rules/books.json';
import catalog from '../../rules/catalog.json';
import defaults from '../../rules/defaults.json';
import fields from '../../rules/fields.json';
import lifeEvents from '../../rules/life-events.json';
import modules from '../../rules/modules.json';
import schools from '../../rules/schools.json';
import tags from '../../rules/tags.json';
import type { RulesFiles } from './rules-data';

/** Only the bundled JSON crosses this type boundary; rules:validate checks it before builds. */
export const bundledRules = ({
  affiliations, archetypes, books, catalog, defaults, fields, lifeEvents, modules, schools, tags
} satisfies Record<keyof RulesFiles, unknown>) as RulesFiles;
