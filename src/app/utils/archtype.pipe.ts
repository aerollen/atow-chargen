import { Pipe, PipeTransform, inject } from '@angular/core';
import { ArchetypeId } from '../rules-engine/rules-data';
import { RulesService } from '../rules-engine/rules.service';

@Pipe({
  name: 'archtype',
  standalone: false
})
export class ArchtypePipe implements PipeTransform {
  private readonly rules = inject(RulesService);

  transform(value: ArchetypeId): string {
    return this.rules.archetypeLabel(value);
  }
}
