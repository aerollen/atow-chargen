import { Character, Option } from '../../character/character';
import { CharacterComponent } from './character.component';
import { TestBed } from '@angular/core/testing';
import { settle } from '../../testing/dom';

/** Start a character using the rules provided by the current test. */
export async function newCharacter() {
  const fixture = TestBed.createComponent(CharacterComponent);
  fixture.componentRef.setInput('character', new Character({ Option: Option.Create }));
  await settle(fixture);
  return fixture;
}
