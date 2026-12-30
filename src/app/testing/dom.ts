import { ComponentFixture } from '@angular/core/testing';

/* Small helpers for driving component templates in specs. */

function root(fixture: ComponentFixture<unknown>): HTMLElement {
  const element: HTMLElement = fixture.nativeElement;
  return element;
}

export function all<T extends Element = HTMLElement>(fixture: ComponentFixture<unknown>, selector: string): T[] {
  return [...root(fixture).querySelectorAll<T>(selector)];
}

export function one<T extends Element = HTMLElement>(fixture: ComponentFixture<unknown>, selector: string): T {
  const element = root(fixture).querySelector<T>(selector);
  if (!element) throw new Error(`Nothing matches '${selector}'`);
  return element;
}

/** Updates the view and waits for what it starts, such as forms registering their controls. */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

/** Picks an option of a select by position, as a player would, and updates the view. */
export async function choose(fixture: ComponentFixture<unknown>, select: HTMLSelectElement | string, index: number): Promise<void> {
  // A form control listens for changes only once it is registered, which happens asynchronously.
  await fixture.whenStable();
  const element = typeof select === 'string' ? one<HTMLSelectElement>(fixture, select) : select;
  await selectOption(fixture, element, index);
}

function selectOption(fixture: ComponentFixture<unknown>, element: HTMLSelectElement, index: number) {
  element.selectedIndex = index;
  element.dispatchEvent(new Event('change'));
  return settle(fixture);
}

/** Picks the option of a select whose text is this, and updates the view. */
export async function chooseText(fixture: ComponentFixture<unknown>, select: HTMLSelectElement | string, text: string): Promise<void> {
  await fixture.whenStable();
  const element = typeof select === 'string' ? one<HTMLSelectElement>(fixture, select) : select;
  const index = [...element.options].findIndex(option => option.textContent?.trim() === text);
  if (index < 0) throw new Error(`No option '${text}' in [${[...element.options].map(option => option.textContent?.trim()).join(', ')}]`);
  await selectOption(fixture, element, index);
}

/** Types into a text box and leaves it, and updates the view. */
export async function type(fixture: ComponentFixture<unknown>, input: HTMLInputElement | string, text: string, event = 'blur'): Promise<void> {
  await fixture.whenStable();
  const element = typeof input === 'string' ? one<HTMLInputElement>(fixture, input) : input;
  element.value = text;
  element.dispatchEvent(new Event(event));
  await settle(fixture);
}

/** The visible texts of a select's options, without the placeholder. */
export function optionTexts(select: HTMLSelectElement): string[] {
  return [...select.options].filter(option => !option.hidden).map(option => option.textContent?.trim() ?? '');
}

/** Complete required form choices that are incidental to a stage scenario. */
export async function fillChoices(fixture: ComponentFixture<unknown>, host: Element = root(fixture)) {
  for (let i = 0; i < 30; i++) {
    const clanService = host.querySelector<HTMLInputElement>('input.clan-service:not(:checked)');
    if (clanService) {
      clanService.checked = true;
      clanService.dispatchEvent(new Event('change'));
      await settle(fixture);
      continue;
    }
    const input = [...host.querySelectorAll<HTMLInputElement>('input[type="text"]')].find(item => !item.value);
    if (input) { await type(fixture, input, 'Test'); continue; }
    const select = [...host.querySelectorAll<HTMLSelectElement>('select[title="or"], app-stat-choice select')].find(item => item.selectedIndex <= 0 && [...item.options].some((option, index) => index > 0 && !option.disabled));
    if (select) { await choose(fixture, select, [...select.options].findIndex((option, index) => index > 0 && !option.disabled)); continue; }
    break;
  }
}
