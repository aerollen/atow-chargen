import { Requirement } from '../../rules-engine/rules-data';

/** Domain model for displaying a requirement's visibility. */
export class ReqDisplay {
  constructor(readonly requirement: Requirement | undefined) {}

  isVisible(): boolean {
    return this.requirement !== undefined;
  }
}
