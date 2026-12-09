import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, QueryList, ViewChildren, inject } from '@angular/core';
import { Award, StatOption, expandOptions } from '../../../rules-engine/experience';
import { SuggestedModifier, outcomeFor, rollRange } from '../../../rules-engine/life-events';
import { Citation, LifeEventOutcome } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { RngService } from '../../../utils/rng.service';
import { SetExpComponent } from '../../../utils/set-exp/set-exp.component';
import { Report, SavedLifeEvent } from '../../../character/saved';

/** A roll on the random life event table, and sharing out the XP it gives or takes. */
@Component({
  selector: 'app-random-life-event',
  templateUrl: './random-life-event.component.html',
  styleUrls: ['./random-life-event.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class RandomLifeEventComponent implements OnInit {
  @Input({ required: true }) stage!: number;
  @Input() suggestedModifiers: SuggestedModifier[] = [];
  @ViewChildren(SetExpComponent) setExp!: QueryList<SetExpComponent>;
  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();

  currentRoll = 0;
  rerollCount = 0;
  acceptance = false;
  applySuggestedModifiers = true;
  customModifiers: SuggestedModifier[] = [];
  private acceptedModifiers: SuggestedModifier[] = [];
  private manualModifiers: SuggestedModifier[] = [];

  /** Every stat; and the stats of the kinds an outcome may restrict XP to. */
  readonly anyStats: StatOption[];
  private readonly restrictedCache = new Map<string, StatOption[]>();

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);
  private readonly rng = inject(RngService);

  constructor() {
    this.anyStats = expandOptions(this.rules.catalog, this.rules.catalog.allKinds.map(kind => ({ AnyOf: kind.Id })));
  }

  get citation(): Citation {
    return this.rules.files.lifeEvents.Citation;
  }

  get appliedModifiers(): SuggestedModifier[] {
    if (this.acceptance) return this.acceptedModifiers;
    return this.applySuggestedModifiers
      ? this.suggestedModifiers
      : [
        ...this.selectedSuggestions,
        ...this.customModifiers.filter(modifier => modifier.value !== 0)
          .map(({ label, value }) => ({ label: label.trim() || 'Custom modifier', value }))
      ];
  }

  private get selectedSuggestions(): SuggestedModifier[] {
    return this.suggestedModifiers.filter(modifier => this.isModifierSelected(modifier));
  }

  get hasIncompleteCustomModifiers(): boolean {
    return !this.applySuggestedModifiers && this.customModifiers.some(modifier => modifier.value === 0);
  }

  addCustomModifier(): void {
    this.customModifiers.push({ label: '', value: 0 });
  }

  removeCustomModifier(modifier: SuggestedModifier): void {
    this.customModifiers = this.customModifiers.filter(entry => entry !== modifier);
  }

  setCustomModifierValue(modifier: SuggestedModifier, value: number): void {
    modifier.value = Number.isSafeInteger(value) ? value : 0;
  }

  isModifierSelected(modifier: SuggestedModifier): boolean {
    return this.manualModifiers.some(entry => entry.label === modifier.label && entry.value === modifier.value);
  }

  setModifierSelected(modifier: SuggestedModifier, checked: boolean): void {
    if (this.acceptance || this.applySuggestedModifiers) return;
    this.manualModifiers = this.manualModifiers.filter(entry =>
      entry.label !== modifier.label || entry.value !== modifier.value);
    if (checked) this.manualModifiers.push(modifier);
  }

  get modifierTotal(): number {
    return this.appliedModifiers.reduce((total, modifier) => total + modifier.value, 0);
  }

  get finalRoll(): number {
    const [lowest, highest] = rollRange(this.rules.files.lifeEvents.Outcomes);
    return Math.min(Math.max(this.currentRoll + this.modifierTotal, lowest), highest);
  }

  get outcome(): LifeEventOutcome {
    return outcomeFor(this.rules.files.lifeEvents.Outcomes, this.finalRoll);
  }

  /** XP the outcome gives (or takes) at this stage. */
  get stageExperience(): number {
    return this.outcome.Experience[String(this.stage)] ?? 0;
  }

  /** XP that must go to the restricted kinds: the outcome's fraction, rounded up. */
  get restrictedExperience(): number {
    const restricted = this.outcome.Restricted;
    return restricted ? Math.ceil(this.stageExperience / restricted.Fraction) : 0;
  }

  get restrictedOptions(): StatOption[] {
    const kinds = this.outcome.Restricted?.Kinds ?? [];
    const key = kinds.join(',');
    if (!this.restrictedCache.has(key)) {
      this.restrictedCache.set(key, expandOptions(this.rules.catalog, kinds.map(kind => ({ AnyOf: kind }))));
    }
    return this.restrictedCache.get(key)!;
  }

  /** The restricted kinds by name, such as `Attribute/Trait`. */
  get restrictedKinds(): string {
    return (this.outcome.Restricted?.Kinds ?? [])
      .map(kind => this.rules.catalog.allKinds.find(entry => entry.Id === kind)?.Label ?? kind)
      .join('/');
  }

  get isComplete(): boolean {
    if (!this.acceptance) return false;
    return this.stageExperience === 0 || (this.setExp?.toArray() ?? []).every(set => set.isComplete);
  }

  get experience(): Award[] {
    return (this.setExp?.toArray() ?? []).filter(set => set.isComplete).flatMap(set => set.experience);
  }

  ngOnInit(): void {
    this.currentRoll = this.roll();
  }

  reroll(): void {
    this.currentRoll = this.roll();
    this.rerollCount++;
  }

  acceptRoll(): void {
    if (!this.acceptance && this.hasIncompleteCustomModifiers) return;
    if (!this.acceptance) this.acceptedModifiers = [...this.appliedModifiers];
    this.acceptance = !this.acceptance;
    this.ref.detectChanges();
    this.onChange();
  }

  onChange(): void {
    this.changed.emit();
    if (this.isComplete) this.complete.emit(this.experience);
  }

  snapshot(): SavedLifeEvent {
    return {
      roll: this.currentRoll,
      rerolls: this.rerollCount,
      applyModifiers: this.applySuggestedModifiers,
      accepted: this.acceptance,
      modifiers: (this.acceptance ? this.acceptedModifiers : this.applySuggestedModifiers ? [] : this.selectedSuggestions)
        .map(({ label, value }) => ({ label, value })),
      ...(this.customModifiers.length ? { customModifiers: this.customModifiers.map(modifier => ({ ...modifier })) } : {}),
      shares: (this.setExp?.toArray() ?? []).map(set => set.snapshot())
    };
  }

  /** Takes the saved roll and the modifiers it was accepted with, instead of rolling, and shares its XP out as saved. */
  restore(saved: SavedLifeEvent, report: Report): void {
    this.currentRoll = saved.roll;
    this.rerollCount = saved.rerolls;
    this.applySuggestedModifiers = saved.applyModifiers;
    this.acceptance = saved.accepted;
    this.acceptedModifiers = saved.accepted ? saved.modifiers.map(({ label, value }) => ({ label, value })) : [];
    this.customModifiers = saved.customModifiers?.map(modifier => ({ ...modifier })) ?? [];
    // Accepted saves include applied custom modifiers after the selected suggestions.
    const appliedCustomCount = saved.accepted ? this.customModifiers.filter(modifier => modifier.value !== 0).length : 0;
    this.manualModifiers = saved.applyModifiers ? [] : saved.modifiers.slice(0, saved.modifiers.length - appliedCustomCount);
    this.ref.detectChanges();
    if (!saved.accepted) return this.onChange();
    (this.setExp?.toArray() ?? []).forEach((set, index) => {
      const share = saved.shares[index];
      if (share) set.restore(share, report);
    });
    this.onChange();
  }

  modifierSign(value: number): string {
    return value > 0 ? '+' : '';
  }

  private roll(): number {
    let total = 0;
    for (let die = 0; die < this.rules.files.lifeEvents.Dice; die++) total += this.rng.Roll();
    return total;
  }
}
