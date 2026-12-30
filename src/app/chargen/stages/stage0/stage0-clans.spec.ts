import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { RulesService } from '../../../rules-engine/rules.service';
import { XpLedger } from '../../../rules-engine/xp';
import { all, choose, chooseText, fillChoices } from '../../../testing/dom';
import { Stage0Component } from './stage0.component';
import { originFixture } from './testing';

type Fixture = ComponentFixture<Stage0Component>;

function checkClanSkills(loaded: Fixture, [clan, campaign]: ClanAward) {
  if (clan === 'Wolf') {
    const picks = loaded.componentInstance.affiliationExperience.filter(a => a.Quantity === 5 && a.Stat.startsWith('skill:'));
    expect(picks).toEqual(campaign === '2800' ? [
      { Stat: 'skill:interest', Params: { subskill: 'Test' }, Quantity: 5 },
      { Stat: 'skill:leadership', Quantity: 5 }, { Stat: 'skill:negotiation', Quantity: 5 }
    ] : [
      { Stat: 'skill:negotiation', Quantity: 5 }, { Stat: 'skill:perception', Quantity: 5 },
      { Stat: 'skill:strategy', Quantity: 5 }
    ]);
  }
  if (clan === 'Steel Viper') expect(loaded.componentInstance.affReqs).toContainEqual({
    Stat: 'trait:trueborn', Op: '>=', Level: 2
  });
  if (clan === 'Coyote') expect(loaded.componentInstance.affiliationExperience).toContainEqual({
    Stat: 'skill:survival', Params: { subskill: 'Test' }, Quantity: 5
  });
  if (clan === 'Fire Mandrill') expect(loaded.componentInstance.affiliationExperience).toEqual(expect.arrayContaining([
    { Stat: 'attribute:edge', Quantity: -20 },
    { Stat: 'skill:language', Params: { subskill: 'Chinese' }, Quantity: 20 },
    { Stat: 'skill:tactics', Params: { subskill: 'infantry' }, Quantity: 10 }
  ]));
}

function checkClanTraits(loaded: Fixture, [clan, , award]: ClanAward) {
  const stage = loaded.componentInstance;
  const ledger = XpLedger.fromAwards(TestBed.inject(RulesService).catalog, [...stage.experience, ...stage.affiliationExperience]);
  if (clan === 'Ghost Bear') expect(loaded.componentInstance.affiliationExperience).toContainEqual({
    Stat: 'skill:art', Params: { subskill: 'Test' }, Quantity: 10
  });
  if (clan === 'Smoke Jaguar') {
    const hate = award.Stat === 'trait:compulsion';
    expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Distrust Nova Cats' } })).toBe(-75);
    expect(ledger.xp({ Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Mongoose' } })).toBe(hate ? -100 : 0);
    expect(ledger.xp({ Stat: 'trait:reputation' })).toBe(hate ? -75 : -175);
  }
  if (clan === 'Jade Falcon') {
    const compulsion = (trigger: string) => ledger.xp({ Stat: 'trait:compulsion', Params: { trigger } });
    expect(compulsion('Falcon Pride')).toBe(-100);
    expect(compulsion('Hate Clan Wolf')).toBe(-50);
    expect(compulsion('Hate Steel Vipers')).toBe(0);
  }
  if (clan === 'Ice Hellion') {
    expect(ledger.xp({ Stat: 'skill:interest', Params: { subskill: 'Clan Remembrance' } })).toBe(35);
    expect(ledger.xp({ Stat: 'trait:combat-sense' })).toBe(50);
    expect(ledger.xp({ Stat: 'skill:swimming' })).toBe(0);
  }
}

async function chooseClanAwards(view: Fixture, [clan, campaign, award]: ClanAward) {
  if (clan === 'Wolf' && campaign === '2950') {
    const picks = all<HTMLSelectElement>(view, 'app-stage0-subaff app-pick-exp select[title="or"]');
    await chooseText(view, picks[0], 'Negotiation');
    await chooseText(view, picks[1], 'Perception');
    await chooseText(view, picks[2], 'Strategy');
  }
  if (clan === 'Smoke Jaguar') await choose(view, 'app-stage0-subaff select[title="or"]', award.Stat === 'trait:compulsion' ? 1 : 2);
  if (clan === 'Coyote') await choose(view, 'app-stage0-subaff select[title="or"]', 3);
  if (clan === 'Fire Mandrill') {
    const scope = 'app-stage0-subaff';
    const [attribute, trait, skill] = all<HTMLSelectElement>(view, scope + ' select[title="or"]');
    await choose(view, attribute, 7);
    await choose(view, trait, campaign === '2800' ? 5 : 4);
    if (campaign === '2950') await chooseText(view, scope + ' app-or-exp app-stat-choice select', 'Computers');
    await choose(view, skill, 5);
  }
}

  // Era Digest: Golden Century, Homeworld Clan sub-affiliations.
const clanAwards = [
  ['Blood Spirit', '2800', { Stat: 'trait:equipped', Quantity: -25 }],
  ['Blood Spirit', '2950', { Stat: 'trait:equipped', Quantity: -25 }],
  ['Burrock', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Blood Spirit' }, Quantity: -50 }],
  ['Ghost Bear', '2870', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -100 }],
  ['Ice Hellion', '2800', { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }],
  ['Ice Hellion', '2950', { Stat: 'skill:survival', Params: { subskill: 'Arctic' }, Quantity: 10 }],
  ['Jade Falcon', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Falcon Pride' }, Quantity: -100 }],
  ['Wolf', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Wolf Pride' }, Quantity: -100 }],
  ['Wolf', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Wolf' }, Quantity: 10 }],
  ['Steel Viper', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -75 }],
  ['Steel Viper', '2950', { Stat: 'skill:survival', Params: { subskill: 'Test' }, Quantity: 15 }],
  ['Star Adder', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Clan Honor' }, Quantity: -50 }],
  ['Star Adder', '2950', { Stat: 'skill:leadership', Quantity: 5 }],
  ['Snow Raven', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Paranoia' }, Quantity: -200 }],
  ['Snow Raven', '2950', { Stat: 'skill:zero-g-operations', Quantity: 15 }],
  ['Smoke Jaguar', '2800', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Mongoose' }, Quantity: -100 }],
  ['Smoke Jaguar', '2950', { Stat: 'trait:reputation', Quantity: -100 }],
  ['Sea Fox', '2800', { Stat: 'attribute:edge', Quantity: -50 }],
  ['Sea Fox', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Diamond Shark' }, Quantity: 10 }],
  ['Nova Cat', '2800', { Stat: 'trait:sixth-sense', Quantity: 100 }],
  ['Nova Cat', '2950', { Stat: 'skill:interest', Params: { subskill: 'Nova Cat Vision Quest' }, Quantity: 15 }],
  ['Mongoose', '2800', { Stat: 'attribute:willpower', Quantity: 10 }],
  ['Mongoose', '2950', { Stat: 'skill:protocol', Params: { subskill: 'Mongoose' }, Quantity: 10 }],
  ['Jade Falcon', '2950', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Clan Wolf' }, Quantity: -50 }],
  ['Ghost Bear', '2922', { Stat: 'trait:compulsion', Params: { trigger: "Hate Hell's Horses" }, Quantity: -200 }],
  ["Hell's Horses", '2921', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Fire Mandrill' }, Quantity: -100 }],
  ["Hell's Horses", '2922', { Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity: -200 }],
  ['Cloud Cobra', '2900', { Stat: 'skill:interest', Params: { subskill: 'Theology/Test' }, Quantity: 20 }],
  ['Fire Mandrill', '2800', { Stat: 'trait:sixth-sense', Quantity: 100 }],
  ['Fire Mandrill', '2950', { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:computers' }, Quantity: 100 }],
  ['Coyote', '2950', { Stat: 'trait:natural-aptitude', Params: { skill: 'skill:technician', subskill: 'aeronautics' }, Quantity: 20 }]
] as const;

type ClanCase = typeof clanAwards[number];
type ClanAward = [ClanCase[0], ClanCase[1], ClanCase[2]];


// ER:3062 p. 154 and core Invading Clan: creation year, not birth, selects Ghost Bear XP.
it.each([3061, 3062, 3063, 3075, 3076, 3080])('restores the Ghost Bear package for play in %i', async campaign => {
  const view = originFixture('Invading Clan', 'Ghost Bear', campaign, 21, 'Warrior (Other)');
  await fillChoices(view);
  const stage = view.componentInstance;
  expect(stage.isComplete).toBe(true);
  const awards = stage.affiliationExperience;
  stage.restore(stage.snapshot(), message => { throw new Error(message); });
  expect(stage.affiliationExperience).toEqual(awards);
  const hate = { Stat: 'trait:compulsion', Params: { trigger: "Hate Hell's Horses" } };
  expect(awards).toContainEqual({ ...hate, Quantity: campaign <= 3062 ? -50 : -25 });
  expect(awards).not.toContainEqual({ ...hate, Quantity: campaign <= 3062 ? -25 : -50 });
});

// Provisional parent transitions: Hell's Horses migration and FM:3085 Raven Alliance formation.
it.each([
  ["Hell's Horses", 3069, 'Homeworld Clan', -100],
  ["Hell's Horses", 3070, 'Invading Clan', -25],
  ['Snow Raven', 3074, 'Homeworld Clan', 10],
  ['Snow Raven', 3075, 'Invading Clan', 10]
] as const)('restores %s in %i under %s', async (clan, campaign, parent, Quantity) => {
  const view = originFixture(parent, clan, campaign, 21, 'Warrior (Other)');
  await fillChoices(view);
  const stage = view.componentInstance;
  const awards = stage.affiliationExperience;
  stage.restore(stage.snapshot(), message => { throw new Error(message); });
  expect(stage.isComplete).toBe(true);
  expect(stage.affiliationExperience).toEqual(awards);
  expect(awards).toContainEqual(clan === 'Snow Raven' ? { Stat: 'skill:zero-g-operations', Quantity }
    : { Stat: 'trait:compulsion', Params: { trigger: 'Hate Ghost Bears' }, Quantity });
  expect(awards.some(a => a.Stat === 'trait:compulsion' && a.Params?.['trigger'] === 'Arrogance')).toBe(parent === 'Invading Clan');
});

describe('Golden Century Clan awards', () => {
  it.each(clanAwards)('restores %s and its core caste in %s', async (...row) => {
    const [clan, campaign, award] = row;
    const advanced = (clan === 'Ghost Bear' || clan === "Hell's Horses") && campaign === '2922';
    const naval = clan === 'Snow Raven' && campaign === '2950';
    const caste = naval ? 'Aerospace (Naval)' : advanced ? 'Elemental (Advanced)' : 'Warrior (Other)';
    const view = originFixture('Homeworld Clan', clan, Number(campaign), 25, caste);
    if (clan === 'Wolf') expect(view.nativeElement.textContent).toContain('Widowmaker');
    await chooseClanAwards(view, row);
    await fillChoices(view);
    const stage = view.componentInstance;
    expect(stage.isComplete).toBe(true);
    const awards = stage.affiliationExperience;
    stage.restore(stage.snapshot(), message => { throw new Error(message); });
    expect(stage.affiliationExperience).toEqual(awards);
    expect(awards).toEqual(expect.arrayContaining([
      { Stat: 'trait:compulsion', Params: { trigger: 'Distrust of Inner Sphere' }, Quantity: -200 },
      award, { Stat: 'trait:reputation', Quantity: naval ? 75 : advanced ? 100 : -75 }
    ]));
    if (naval) expect(stage.selectedPhenotype).toBe('aerospace');
    checkClanTraits(view, row);
    checkClanSkills(view, row);
  });
});
