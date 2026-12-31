import { TestBed } from '@angular/core/testing';
import { AppModule } from '../../../app.module';
import { EMPTY_EXPERIENCE } from '../../../character/saved';
import { bundledRules } from '../../../rules-engine/rules-files';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { Stage0Component } from './stage0.component';

/** Load a bundled origin directly so only scenario-specific XP choices need form controls. */
export function originFixture(
  primary: string, origin: string | undefined, campaign: number, age: number,
  caste?: 'Aerospace (Naval)' | 'Elemental (Advanced)' | 'Warrior (Other)' | 'No military training' | 'Martian Citizen' | 'Elemental'
) {
  TestBed.configureTestingModule({ imports: [AppModule], providers: [provideTestRules(bundledRules)] });
  const view = TestBed.createComponent(Stage0Component);
  view.componentRef.setInput('startingYear', campaign - age);
  view.componentRef.setInput('campaignYear', campaign);
  view.componentRef.setInput('goldenCentury', primary === 'Homeworld Clan');
  view.detectChanges();
  const stage = view.componentInstance;
  const affiliation = stage.aff!.affiliations.find(a => a.Label === primary);
  const sub = affiliation?.Subaffiliations.find(s => s.Label === origin);
  if (!affiliation || (origin !== undefined && !sub)) throw new Error(`Missing ${primary} origin ${origin} in ${campaign}`);
  stage.restore({
    affiliation: {
      affiliation: affiliation.Id, subaffiliation: sub?.Id,
      overlay: sub?.Overlays?.find(o => o.Label === caste)?.Id,
      experience: EMPTY_EXPERIENCE, subaffiliationExperience: EMPTY_EXPERIENCE
    },
    language: {},
    phenotype: caste === 'Aerospace (Naval)' ? 'aerospace' : undefined
  }, message => { throw new Error(message); });
  return view;
}
