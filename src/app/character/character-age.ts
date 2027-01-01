import { clampYear, Year, YearRange } from '../rules-engine/year';

/** Starting age and birth year within the setting's year range. */
export class CharacterAge {
  constructor(private readonly range: YearRange, private readonly minimumAge: number, private year: number, private age: number) {}

  get startingYear(): Year {
    return clampYear(Math.max(this.year, this.range.earliest + this.minimumAge), this.range);
  }
  
  set startingYear(value: number) {
    if (!Number.isFinite(value)) return;
    const previous = this.startingYear;
    this.year = value;
    this.startingAge += this.startingYear - previous;
  }

  get startingAge(): number {
    return Math.min(Math.max(this.minimumAge, this.age), this.startingYear - this.range.earliest);
  }

  set startingAge(value: number) {
    if (Number.isFinite(value)) this.age = Math.max(value, this.minimumAge);
  }

  get yearOfBirth(): Year {
    return clampYear(this.startingYear - this.startingAge, this.range);
  }

  set yearOfBirth(value: number) {
    if (Number.isFinite(value)) this.startingAge = this.startingYear - Math.max(value, this.range.earliest);
  }

  get maxBirthYear(): number {
    return this.startingYear - this.minimumAge;
  }
}
