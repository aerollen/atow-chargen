import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ViewChild, inject } from '@angular/core';
import { disclosure } from './utils/disclosure';
import { Character, Option } from './character/character';
import { CharacterComponent } from './chargen/character/character.component';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AppComponent {
  title = 'atow';
  readonly characterActions = this.createCharacterActions();

  character?: Character;

  @ViewChild('char') char?: CharacterComponent;

  private readonly ref = inject(ChangeDetectorRef);

  private createCharacterActions() {
    let report: { file: string; problems: readonly string[] } | undefined;

    const load = async (file: File) => {
      const parsed = await Promise.all([import('./character/parse-saved'), file.text()]).then(
        ([{ parseSavedCharacter }, text]) => parseSavedCharacter(text),
        () => ({ problems: ['Could not read the file or load the character validator. Please try again.'] })
      );
      let problems: readonly string[];
      if ('problems' in parsed) {
        problems = parsed.problems;
      } else {
        this.replaceCharacter();
        problems = this.char?.restore(parsed.character) ?? ['The character form didn’t open.'];
      }
      report = problems.length ? { file: file.name, problems } : undefined;
      this.ref.detectChanges();
    };

    return {
      ...disclosure(true, () => !!this.character),

      get report() { return report; },

      start: () => {
        report = undefined;
        this.replaceCharacter();
      },

      save: () => {
        const saved = this.char?.snapshot();
        if (!saved) return;
        const blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${fileName(saved.vitals.name)}.json`;
        link.click();
        URL.revokeObjectURL(link.href);
      },

      load,

      async pick(input: HTMLInputElement) {
        const file = input.files?.[0];
        // Let the player select the same file again.
        input.value = '';
        if (file) await load(file);
      },
    };
  }

  /** Starts a new form, dropping the old one's state entirely. */
  private replaceCharacter(): void {
    this.character = undefined;
    this.ref.detectChanges();
    this.character = new Character({ Option: Option.Create });
    this.ref.detectChanges();
  }
}

/** A file name from the character's name: letters, digits and dashes, or "character". */
export function fileName(name: string): string {
  const cleaned = name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'character';
}
