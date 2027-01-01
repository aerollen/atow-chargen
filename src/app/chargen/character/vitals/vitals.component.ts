import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild, inject } from '@angular/core';
import { ReplaySubject } from 'rxjs';
import { Character } from '../../../character/character';
import { CharacterAge } from '../../../character/character-age';
import { ArchetypeId, Vitals } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { CampaignTheater, goldenCenturyYear } from '../../../rules-engine/rules';
import { Year } from '../../../rules-engine/year';
import { pointsOnlyEvent } from '../../../rules-engine/life-events';
import { Report, SavedVitals } from '../../../character/saved';

@Component({
  selector: 'app-vitals',
  templateUrl: './vitals.component.html',
  styleUrls: ['./vitals.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class VitalsComponent implements OnInit {
  private currentCharacter!: Character;
  private initialized = false;

  @Input({ required: true }) set character(value: Character) {
    this.currentCharacter = value;
    value.initializeTargetExperience(this.limits.TargetExperience);
    if (this.initialized) {
      this.startingYearChanged.next(this.age.startingYear);
      this.birthYearChanged.next(this.age.yearOfBirth);
    }
  }

  get character(): Character { return this.currentCharacter; }
  @ViewChild('startYear') startYear!: ElementRef<HTMLInputElement>;
  @ViewChild('startAge') startAge!: ElementRef<HTMLInputElement>;
  @ViewChild('birthYear') birthYear!: ElementRef<HTMLInputElement>;
  @Output() archtypeChanged = new EventEmitter<ArchetypeId>();
  @Output() characterChanged = new EventEmitter<Character>();
  @Output() campaignChanged = new EventEmitter<void>();
  @Output() startingYearChanged = new ReplaySubject<Year>(1);
  @Output() birthYearChanged = new ReplaySubject<Year>(1);

  readonly limits: Vitals;
  readonly goldenCenturyYear = goldenCenturyYear;

  private readonly ref = inject(ChangeDetectorRef);
  private readonly rules = inject(RulesService);
  readonly hasPointsOnlyEvents = this.rules.files.lifeEvents.Outcomes.some(o => o.PointsOnlyPercent !== undefined);
  pointsRoll?: number;
  get pointsResult() {
    return this.pointsRoll == null ? undefined : pointsOnlyEvent(this.rules.files.lifeEvents.Outcomes, this.pointsRoll, this.targetExperience);
  }

  constructor() {
    this.limits = this.rules.vitals;
  }

  get age(): CharacterAge {
    return this.character.initializeAge(this.limits);
  }

  get targetExperience(): number {
    return this.character?.targetExperience ?? this.limits.TargetExperience;
  }

  get archtypes(): ArchetypeId[] {
    return this.rules.archetypeIds;
  }

  ngOnInit(): void {
    this.initialized = true;
    this.startingYearChanged.next(this.age.startingYear);
    this.birthYearChanged.next(this.age.yearOfBirth);
  }

  nameChanged(input: HTMLInputElement): void {
    this.character.Name = input.value;
    this.characterChanged.emit(this.character);
  }

  ageChanged(): void {
    this.age.startingAge = this.startAge.nativeElement.valueAsNumber;
    this.startAge.nativeElement.valueAsNumber = this.age.startingAge;
    this.characterChanged.emit(this.character);
    this.birthYearChanged.next(this.age.yearOfBirth);
    this.ref.detectChanges();
  }

  targetExperienceChanged(input: HTMLInputElement): void {
    if (!Number.isFinite(input.valueAsNumber)) return;
    this.character.setTargetExperience(input.valueAsNumber, this.limits.MinimumTargetExperience);
    input.valueAsNumber = this.targetExperience;
    this.characterChanged.emit(this.character);
    this.ref.detectChanges();
  }

  selectGoldenCentury(enabled: boolean): void {
    if (enabled === this.character.goldenCentury) return;
    this.character.goldenCentury = enabled;
    this.campaignChanged.emit();
    this.characterChanged.emit(this.character);
  }

  selectCampaignTheater(theater: CampaignTheater | undefined): void {
    if (theater === this.character.campaignTheater) return;
    this.character.campaignTheater = theater;
    this.campaignChanged.emit();
    this.characterChanged.emit(this.character);
  }

  startYearChanged(): void {
    this.age.startingYear = this.startYear.nativeElement.valueAsNumber;
    this.startYear.nativeElement.valueAsNumber = this.age.startingYear;
    if (this.character.goldenCentury && !goldenCenturyYear(this.age.startingYear)) this.selectGoldenCentury(false);
    else if (this.character.campaignTheater && this.age.startingYear <= 3085) this.selectCampaignTheater(undefined);
    else this.characterChanged.emit(this.character);
    this.startingYearChanged.next(this.age.startingYear);
    this.ref.detectChanges();
  }

  snapshot(): SavedVitals {
    return {
      name: this.character.Name,
      startingYear: this.age.startingYear,
      ...(this.character.goldenCentury ? { goldenCentury: true } : {}),
      ...(this.character.campaignTheater ? { campaignTheater: this.character.campaignTheater } : {}),
      startingAge: this.age.startingAge,
      targetExperience: this.targetExperience,
      ...(this.character.archetype ? { archetype: this.character.archetype } : {})
    };
  }

  restore(saved: SavedVitals, report: Report): void {
    this.character.Name = saved.name;
    this.age.startingYear = saved.startingYear;
    this.character.goldenCentury = !!saved.goldenCentury && goldenCenturyYear(this.age.startingYear);
    if (saved.goldenCentury && !this.character.goldenCentury) report('Golden Century requires a campaign year from 2800 through 2950');
    this.character.campaignTheater = this.age.startingYear > 3085 ? saved.campaignTheater : undefined;
    this.age.startingAge = saved.startingAge;
    this.character.targetExperience = saved.targetExperience;
    if (saved.archetype && this.archtypes.includes(saved.archetype)) this.character.archetype = saved.archetype;
    else if (saved.archetype) report(`the archetype '${saved.archetype}' isn't offered`);
    this.startingYearChanged.next(this.age.startingYear);
    this.birthYearChanged.next(this.age.yearOfBirth);
    this.characterChanged.emit(this.character);
    this.ref.detectChanges();
  }

  yearOfBirthChanged(): void {
    this.age.yearOfBirth = this.birthYear.nativeElement.valueAsNumber;
    this.birthYear.nativeElement.valueAsNumber = this.age.yearOfBirth;
    this.characterChanged.emit(this.character);
    this.birthYearChanged.next(this.age.yearOfBirth);
    this.ref.detectChanges();
  }

  currentArchtypeChanged(archetype: ArchetypeId | undefined): void {
    this.character.archetype = archetype;
    if (archetype) this.archtypeChanged.emit(archetype);
    this.characterChanged.emit(this.character);
  }
}
