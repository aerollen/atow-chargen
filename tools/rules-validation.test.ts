import { expect, test } from 'vitest';
import { RulesParser } from '../src/app/rules-engine/parse';
import { bundledRules } from '../src/app/rules-engine/rules-files';
import { rulesSchemas } from '../src/app/rules-engine/schema';
import affiliationsSchema from '../src/rules/schema/affiliations.schema.json';
import archetypesSchema from '../src/rules/schema/archetypes.schema.json';
import booksSchema from '../src/rules/schema/books.schema.json';
import catalogSchema from '../src/rules/schema/catalog.schema.json';
import defaultsSchema from '../src/rules/schema/defaults.schema.json';
import defsSchema from '../src/rules/schema/defs.schema.json';
import fieldsSchema from '../src/rules/schema/fields.schema.json';
import lifeEventsSchema from '../src/rules/schema/life-events.schema.json';
import modulesSchema from '../src/rules/schema/modules.schema.json';
import schoolsSchema from '../src/rules/schema/schools.schema.json';
import tagsSchema from '../src/rules/schema/tags.schema.json';

/** The committed JSON Schemas for the bundled rule files, by file name. */
const bundledSchemas = {
  affiliations: affiliationsSchema, archetypes: archetypesSchema, books: booksSchema, catalog: catalogSchema,
  defaults: defaultsSchema, defs: defsSchema, fields: fieldsSchema, 'life-events': lifeEventsSchema,
  modules: modulesSchema, schools: schoolsSchema, tags: tagsSchema
};

test('committed schemas match the bundled rules', () => {
  expect(bundledSchemas).toEqual(rulesSchemas(bundledRules));
});

test('every bundled rule file passes schema validation', () => {
  new RulesParser(bundledSchemas).parse(bundledRules);
});
