import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, QueryList, ViewChildren, inject } from '@angular/core';
import { Award, StatOption, expandOptions } from '../../../rules-engine/experience';
import { LifeEventRoll, SuggestedModifier } from '../../../rules-engine/life-events';
import { Citation } from '../../../rules-engine/rules-data';
import { RulesService } from '../../../rules-engine/rules.service';
import { RngService } from '../../../utils/rng.service';
import { SetExpComponent } from '../../../utils/set-exp/set-exp.component';
import { Report, SavedLifeEvent } from '../../../character/saved';
import { LifeEventDraft } from '../../../character/life-event-draft';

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
  @ViewChildren(SetExpComponent) setExp?: QueryList<SetExpComponent>;
  @Output() complete = new EventEmitter<Award[]>();
  @Output() changed = new EventEmitter<void>();

  /** Every stat; and the stats of the kinds an outcome may restrict XP to. */
  readonly anyStats: StatOption[];
  private readonly restrictedCache = new Map<string, StatOption[]>();

  private readonly rules = inject(RulesService);
  private readonly ref = inject(ChangeDetectorRef);
  private readonly rng = inject(RngService);
  readonly draft = new LifeEventDraft(this.rules.files.lifeEvents.Dice, () => this.rng.Roll());

  constructor() {
    this.anyStats = expandOptions(this.rules.catalog, this.rules.catalog.allKinds.map(kind => ({ AnyOf: kind.Id })));
  }

  get citation(): Citation {
    return this.rules.files.lifeEvents.Citation;
  }

  get appliedModifiers(): SuggestedModifier[] {
    return this.draft.modifiers.applied(this.suggestedModifiers);
  }

  get event(): LifeEventRoll {
    return this.draft.result(this.rules.files.lifeEvents.Outcomes, this.stage, this.suggestedModifiers);
  }

  get restrictedOptions(): StatOption[] {
    const kinds = this.event.outcome.Restricted?.Kinds ?? [];
    const key = kinds.join(',');
    if (!this.restrictedCache.has(key)) {
      this.restrictedCache.set(key, expandOptions(this.rules.catalog, kinds.map(kind => ({ AnyOf: kind }))));
    }
    return this.restrictedCache.get(key)!;
  }

  /** The restricted kinds by name, such as `Attribute/Trait`. */
  get restrictedKinds(): string {
    return (this.event.outcome.Restricted?.Kinds ?? [])
      .map(kind => this.rules.catalog.allKinds.find(entry => entry.Id === kind)?.Label ?? kind)
      .join('/');
  }

  get isComplete(): boolean {
    if (!this.draft.modifiers.accepted) return false;
    return this.event.stageExperience === 0 || (this.setExp?.toArray() ?? []).every(set => set.isComplete);
  }

  get experience(): Award[] {
    return (this.setExp?.toArray() ?? []).filter(set => set.isComplete).flatMap(set => set.experience);
  }

  ngOnInit(): void {
    this.draft.rollInitial();
  }

  acceptRoll(): void {
    if (!this.draft.modifiers.accepted && this.draft.modifiers.incomplete) return;
    this.draft.modifiers.toggleAcceptance(this.suggestedModifiers);
    this.ref.detectChanges();
    this.onChange();
  }

  onChange(): void {
    this.changed.emit();
    if (this.isComplete) this.complete.emit(this.experience);
  }

  snapshot(): SavedLifeEvent {
    return this.draft.snapshot(this.suggestedModifiers, (this.setExp?.toArray() ?? []).map(set => set.snapshot()));
  }

  /** Takes the saved roll and the modifiers it was accepted with, instead of rolling, and shares its XP out as saved. */
  restore(saved: SavedLifeEvent, report: Report): void {
    this.draft.restore(saved);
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
}
