import { SuggestedModifier } from '../rules-engine/life-events';
import { SavedLifeEvent } from './saved';

type SavedModifiers = Pick<SavedLifeEvent, 'applyModifiers' | 'accepted' | 'modifiers' | 'customModifiers'>;

/** Modifier selection and acceptance for a life-event roll. */
export class LifeEventModifiers {
  applySuggested = true;
  accepted = false;
  custom: SuggestedModifier[] = [];
  private manual: SuggestedModifier[] = [];
  private acceptedModifiers: SuggestedModifier[] = [];

  selected(modifier: SuggestedModifier): boolean {
    return this.manual.some(entry => entry.label === modifier.label && entry.value === modifier.value);
  }

  select(modifier: SuggestedModifier, checked: boolean): void {
    if (this.accepted || this.applySuggested) return;
    this.manual = this.manual.filter(entry => entry.label !== modifier.label || entry.value !== modifier.value);
    if (checked) this.manual.push(modifier);
  }

  get incomplete(): boolean {
    return !this.applySuggested && this.custom.some(modifier => modifier.value === 0);
  }

  addCustom(): void {
    this.custom.push({ label: '', value: 0 });
  }

  removeCustom(modifier: SuggestedModifier): void {
    this.custom = this.custom.filter(entry => entry !== modifier);
  }

  setCustomValue(modifier: SuggestedModifier, value: number): void {
    modifier.value = Number.isSafeInteger(value) ? value : 0;
  }

  applied(suggested: readonly SuggestedModifier[]): SuggestedModifier[] {
    if (this.accepted) return this.acceptedModifiers;
    return this.applySuggested ? [...suggested] : [
      ...suggested.filter(modifier => this.selected(modifier)),
      ...this.custom.filter(modifier => modifier.value !== 0).map(({ label, value }) => ({ label: label.trim() || 'Custom modifier', value }))
    ];
  }

  toggleAcceptance(suggested: readonly SuggestedModifier[]): void {
    if (!this.accepted && this.incomplete) return;
    if (!this.accepted) this.acceptedModifiers = [...this.applied(suggested)];
    this.accepted = !this.accepted;
  }

  snapshot(suggested: readonly SuggestedModifier[]): SavedModifiers {
    return {
      applyModifiers: this.applySuggested,
      accepted: this.accepted,
      modifiers: (this.accepted ? this.acceptedModifiers : this.applySuggested ? [] : suggested.filter(modifier => this.selected(modifier)))
        .map(({ label, value }) => ({ label, value })),
      ...(this.custom.length ? { customModifiers: this.custom.map(modifier => ({ ...modifier })) } : {})
    };
  }

  restore(saved: SavedModifiers): void {
    this.applySuggested = saved.applyModifiers;
    this.accepted = saved.accepted;
    this.acceptedModifiers = saved.accepted ? saved.modifiers.map(({ label, value }) => ({ label, value })) : [];
    this.custom = saved.customModifiers?.map(modifier => ({ ...modifier })) ?? [];
    const customCount = saved.accepted ? this.custom.filter(modifier => modifier.value !== 0).length : 0;
    this.manual = saved.applyModifiers ? [] : saved.modifiers.slice(0, saved.modifiers.length - customCount);
  }
}
