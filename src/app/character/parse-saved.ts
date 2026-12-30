import Ajv2020, { ValidateFunction } from 'ajv/dist/2020';
import { SAVED_FORMAT, SAVED_VERSION, SavedCharacter } from './saved';

const id = { type: 'string', pattern: '^[^:]+:.+$' };

const defs = {
  params: { type: 'object', additionalProperties: { type: 'string' } },
  pick: {
    type: 'object',
    properties: { option: { type: 'string' }, params: { $ref: '#/$defs/params' } },
    additionalProperties: false
  },
  share: {
    type: 'object',
    required: ['pick', 'quantity'],
    properties: { pick: { $ref: '#/$defs/pick' }, quantity: { type: 'number' }, next: { $ref: '#/$defs/share' } },
    additionalProperties: false
  },
  experience: {
    type: 'object',
    required: ['or', 'params', 'picks', 'shares'],
    properties: {
      or: { type: 'array', items: { $ref: '#/$defs/pick' } },
      params: { type: 'array', items: { $ref: '#/$defs/params' } },
      picks: { type: 'array', items: { type: 'array', items: { $ref: '#/$defs/pick' } } },
      shares: { type: 'array', items: { $ref: '#/$defs/share' } }
    },
    additionalProperties: false
  },
  affiliation: {
    type: 'object',
    required: ['experience', 'subaffiliationExperience'],
    properties: {
      affiliation: id,
      subaffiliation: id,
      overlay: id,
      serviceYear: { type: 'number' },
      overlayExperience: { $ref: '#/$defs/experience' },
      experience: { $ref: '#/$defs/experience' },
      subaffiliationExperience: { $ref: '#/$defs/experience' }
    },
    additionalProperties: false
  },
  lifeEvent: {
    type: 'object',
    required: ['roll', 'rerolls', 'applyModifiers', 'accepted', 'modifiers', 'shares'],
    properties: {
      roll: { type: 'integer' },
      rerolls: { type: 'integer', minimum: 0 },
      applyModifiers: { type: 'boolean' },
      accepted: { type: 'boolean' },
      modifiers: { type: 'array', items: { $ref: '#/$defs/modifier' } },
      customModifiers: { type: 'array', items: { $ref: '#/$defs/modifier' } },
      shares: { type: 'array', items: { $ref: '#/$defs/share' } }
    },
    additionalProperties: false
  },
  modifier: {
    type: 'object',
    required: ['label', 'value'],
    properties: { label: { type: 'string' }, value: { type: 'integer' } },
    additionalProperties: false
  },
  moduleStage: {
    type: 'object',
    required: ['stage', 'lifeEvent', 'experience'],
    properties: {
      stage: { enum: [1, 2, 4] },
      separateFieldRebate: { type: 'boolean' },
      tourSkillCount: { type: 'integer', minimum: 0, maximum: 10 },
      covertSkillCount: { type: 'integer', minimum: 0, maximum: 6 },
      covertIndependent: { type: 'boolean' },
      clanServiceConfirmed: { type: 'boolean' },
      syndicate: {
        type: 'object', required: ['name', 'language'], additionalProperties: false,
        properties: { name: { type: 'string' }, language: { type: 'string' }, affiliation: id, subaffiliation: id }
      },
      module: id,
      option: { type: 'string' },
      experience: { $ref: '#/$defs/experience' },
      optionExperience: { $ref: '#/$defs/experience' },
      lifeEvent: { $ref: '#/$defs/lifeEvent' },
      newAffiliation: { $ref: '#/$defs/affiliation' }
    },
    additionalProperties: false
  },
  schoolStage: {
    type: 'object',
    required: ['stage', 'lifeEvent', 'experience', 'fields'],
    properties: {
      stage: { const: 3 },
      school: id,
      experience: { $ref: '#/$defs/experience' },
      fields: {
        type: 'array',
        items: {
          type: 'object',
          required: ['level', 'experience'],
          properties: { level: { type: 'string' }, field: id, experience: { $ref: '#/$defs/experience' } },
          additionalProperties: false
        }
      },
      lifeEvent: { $ref: '#/$defs/lifeEvent' },
      newAffiliation: { $ref: '#/$defs/affiliation' }
    },
    additionalProperties: false
  }
};

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  required: ['format', 'version', 'vitals', 'stage0', 'stages'],
  properties: {
    format: { const: SAVED_FORMAT },
    version: { const: SAVED_VERSION },
    ghostBearPilotSkill: { type: 'string' },
    joinedExternalService: { type: 'boolean' },
    rankTrack: { enum: ['enlisted', 'officer'] },
    vitals: {
      type: 'object',
      required: ['name', 'startingYear', 'startingAge', 'targetExperience'],
      properties: {
        name: { type: 'string' },
        startingYear: { type: 'number' },
        goldenCentury: { type: 'boolean' },
        campaignTheater: { type: 'string', enum: ['inner-sphere', 'outside-inner-sphere'] },
        startingAge: { type: 'number' },
        targetExperience: { type: 'number' },
        archetype: { type: 'string' }
      },
      additionalProperties: false
    },
    stage0: {
      type: 'object',
      required: ['affiliation', 'language'],
      properties: { affiliation: { $ref: '#/$defs/affiliation' }, order: { $ref: '#/$defs/affiliation' }, language: { $ref: '#/$defs/pick' }, phenotype: { type: 'string' } },
      additionalProperties: false
    },
    adjustments: { type: 'array', items: { type: 'object', required: ['Stat', 'Quantity', 'source'], properties: { Stat: id, Params: { $ref: '#/$defs/params' }, Quantity: { type: 'integer' }, source: { type: 'string' } }, additionalProperties: false } },
    stages: {
      type: 'array',
      prefixItems: [
        { type: 'object', $ref: '#/$defs/moduleStage', properties: { stage: { const: 1 } } },
        { type: 'object', $ref: '#/$defs/moduleStage', properties: { stage: { const: 2 } } }
      ],
      items: {
        oneOf: [
          { $ref: '#/$defs/schoolStage' },
          { type: 'object', $ref: '#/$defs/moduleStage', properties: { stage: { const: 4 } } }
        ]
      }
    }
  },
  additionalProperties: false,
  $defs: defs
};

let validator: ValidateFunction<SavedCharacter> | undefined;

/** Reads a saved character, or says why the text isn't one. */
export function parseSavedCharacter(text: string): { character: SavedCharacter } | { problems: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { problems: [`The file isn't JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  const validate = validator ??= new Ajv2020({ allErrors: true, strictTuples: false }).compile<SavedCharacter>(schema);
  if (validate(data)) return { character: data };
  const errors = validate.errors ?? [];
  const formatError = errors.find(error => error.instancePath === '/format' || error.instancePath === '/version');
  if (formatError) return { problems: ['The file isn’t a character saved by this version of the app.'] };
  return { problems: errors.map(error => `${error.instancePath || 'The file'} ${error.message ?? 'is invalid'}`) };
}

