# Backlog

## Epic — Adopt RxJS throughout character generation

**Status:** Deferred. Deliver incrementally, starting with Vitals and stage years. Apply the UI and subscription work to every slice.

Use RxJS as the default for application state, derived values, user actions and asynchronous work across the Angular app. Today, [Vitals](src/app/chargen/character/vitals/vitals.component.ts) emits years from multiple handlers, [stages](src/app/chargen/stages/stage.ts) pass changes downstream, and components manually coordinate recalculation and rendering. Edits, stage changes and restoration should all follow the same update path.

Give each state value one owner. Expose read-only Observables, keep writable Subjects private and compose streams with existing pure rules-engine functions. At UI boundaries, use `toSignal()` to read Observable state and `computed()` to derive memoized, synchronous display values. Reuse Angular and RxJS without adding a state management dependency.

### Work items and acceptance criteria

1. **Vitals and character inputs.** Route edits, resets and restored values through the same state streams. Derive age, birth year and campaign year together. Verify each edit produces consistent values without publishing intermediate combinations.

2. **Stage year propagation.** Derive each stage's start year from its predecessor and duration. New stages receive the latest year immediately. Adding, removing or changing a stage updates all successors and disconnects obsolete subscriptions.

3. **Eligibility and stage dependencies.** Combine years, affiliation, phenotype, campaign options and prior choices. Verify available modules, schools and Fields update even when the year stays fixed. Preserve valid choices, clear invalid ones and recompute completion.

4. **Pickers and life events.** Drive Or, Pick, Set and parameter choices from current selections and available awards. Verify remaining picks, exclusions and validation update after edits. Reopening a view or subscribing again must never reroll an event or duplicate an award.

5. **XP and wrap-up.** Derive awards, attribute, trait and skill totals, spending and remaining XP from current selections. Verify replacing or removing a choice reverses exactly its effects. Check individual awards and exclusions as well as totals.

6. **Rendering and change detection.** Bind templates directly to streams with the async pipe. Where the UI needs derived values, use `toSignal()` and `computed()` for values such as a summary of remaining picks. Remove redundant manual refreshes and `detectChanges()` calls. Verify that changing any input to a computed value updates the rendered result without an extra user action. Check choices, totals and validation after edits.

7. **Subscription lifecycle.** Audit all components and services for manual subscriptions, nested subscriptions and publicly writable streams. Use `takeUntilDestroyed()` for component-owned effects and `switchMap` when replacing a source. Verify repeated creation, replacement and teardown leave no stale listeners or duplicate effects.

8. **Save, restore and autosave.** Coordinate load, reset and save actions with consistent character snapshots. Preserve current-format round-trips, incomplete drafts and restoration notices. Evaluate autosave separately within this item. If enabled, test that pending writes cannot overwrite a newly loaded character or persist a partial restore.

### Epic completion

- Write regression tests before each slice. Cover equivalent outcomes from interactive edits and restoration, including seeded life events and repeated stage changes.
- Review remaining imperative update paths across the app and document why any exceptions remain. Keep rule calculations deterministic and independent of subscription order.
- Run the full Angular suite, `npm run rules:verify` and `npm run roundtrip-characters`.

## Epic — Load and combine rules by scope

**Status:** Deferred. Decide whether rules collections and their tests belong in separate projects here or in a separate repository.

Split the [bundled rules](src/app/rules-engine/rules-files.ts) into independently loadable collections. Keep the character generator small enough to build and test without the full published catalog.

| Scope | Applies to |
| --- | --- |
| Core | Every setting and era |
| Setting | One setting across its eras |
| Era | One era within a setting |
| Campaign | One campaign within a setting and era |
| House | Any rule the group chooses to add, replace or disable across these scopes |

### Work items and acceptance criteria

1. **Classify existing rules.** Start with a rule shared across eras and an era-specific exception. Define the shared behavior once and keep each exception in its owning collection.

2. **Load and combine collections.** Resolve core, setting, era and campaign rules in order, then apply selected house rules. Validate dependencies and report conflicting overrides. Switching collections must remove choices and effects unique to the previous selection.

3. **Use the rules engine.** Express behavior through existing rule data, prerequisites and awards wherever possible. Put reusable mechanics in the engine and keep collection-specific decisions out of UI components.

4. **Move tests with their rules.** Compare separate projects with a separate repository using the first migrated collection. Move source-specific fixtures and regression tests alongside each collection and verify them against the engine. Preserve coverage of awards, exclusions and era boundaries.

5. **Minimize chargen dependencies.** Reuse [testWorld](src/app/rules-engine/testing/fixtures.ts) for engine, UI and persistence tests. Keep only the data and integration tests needed to verify loading, composition and character creation. Demonstrate that chargen tests pass without the full catalog.

6. **Restore the same rules.** Record which collections a character uses. Verify save and restore with a campaign and house rules enabled. Report missing collections before applying a different set of rules.

Coordinate with [User-defined homebrew content](#user-defined-homebrew-content) and [GM campaign requirements](#gm-campaign-requirements).

## TankWarrior eligibility alternatives (F01)

**Status:** Deferred campaign options. Default to birth in 3107 or later ([ER:3145 p. 189](../atow-transcripts/rules/erareport3145/affiliations.md#inner-sphere-clans)). At minimum age 16 this implies 3123 for eligibility, not a blanket campaign unlock or completion of required Stage 4.

- Consider an optional first-cohort exception for births in 3106 (ER:3145 p. 125) and a separate campaign-only reading of [Dark Age p. 25](../atow-transcripts/rules/eradigestdarkage.md#inner-sphere-clans). Warn that the latter permits births before the program.
- Keep Trueborn, phenotype, Clan and pre-3135 effects independent of the date option. Test 3106/3107 births, 3122/3123 campaigns, older characters, and 3134/3135 effects.

## Wrap-up purchases and adjustments

**Status:** Deferred.

Support all wrap-up spending and adjustments, including new traits, optional negative traits and improvements to attributes, traits and skills.

### Acceptance criteria

- A catalog-backed picker adds traits and skills not already listed, including required parameters or subskills.
- Players can improve existing attributes, traits and skills, and make any other adjustments the source rules allow.
- Optional negative traits can be taken for additional EXP, up to 10% of starting EXP.
- Negative-trait acquisition stays separate from optimization.
- Purchase restrictions, prerequisites, valid levels, maximums and available EXP are validated.
- The EXP balance shows each cost and gain.
- Changes persist through JSON save and load without duplicate charges.
- Undo reverses one change without affecting other instances, and is blocked or flagged if later purchases depend on it.
- Each adjustment type has regression tests.

### Post-Jihad final adjustments (F09)

- Record the GM’s optional −1/−2 TP hatred assignment with its free XP offset, including undo and restore. Do not award it automatically.
- On a change to the Republic, allow exchange of a selected vehicle’s net Vehicle Level XP for Citizenship and/or Property. Keep other vehicles and Custom Vehicle intact. Depends on per-vehicle identity; declining the exchange must preserve XP.
- Source: [FM:3085 p. 242](../atow-transcripts/rules/fieldmanual3085/role-playing.md#final-adjustments).

## Skill specialties

**Status:** Deferred; out of scope for the current rules-engine work.

The catalog stores specialties as parameters, but adding and removing them does not charge XP. Specialties also currently distinguish XP-ledger entries rather than remaining attached to the underlying skill/subskill.

### Acceptance criteria

- Adding a specialty costs 20 XP and requires GM approval.
- Removing a specialty costs another 20 XP; it does not refund XP.
- A skill/subskill has at most one specialty at a time.
- Adding, removing, or replacing a specialty preserves the underlying skill/subskill XP and level.
- Specialty transaction costs are accounted for separately from skill advancement XP and are persisted without duplicate charges.

**Rules source:** *A Time of War*, “Purchasing Attributes, Traits, and Skills — Skill Specialties”; [source transcript](../atow-transcripts/rules/atimeofwar/finalization.md#skill-specialties).

## Cross-platform publishing

**Status:** Deferred.

The `cleanup` and `copy` publishing steps currently require Windows PowerShell.

### Acceptance criteria

- `npm run publish` works on Windows, macOS and Linux.
- A failed step stops the remaining publish steps.
- The README no longer lists PowerShell as a requirement.

## Character dossier

**Status:** Deferred.

Provide a readable profile of a character for use outside the generator.

### Acceptance criteria

- The export includes stats, skills, traits and life path.
- It prints legibly.
- Incomplete characters are clearly marked.

## Save-file compatibility

**Status:** Deferred.

Saved characters should remain usable as the rules data and save format change.

### Acceptance criteria

- Saved JSON includes a format version.
- Older saves are migrated, and anything that cannot be restored is reported.
- Tests load saves from earlier versions, including incomplete characters.

## Life-path timeline

**Status:** Deferred.

Present the character's history as a narrative timeline.

### Acceptance criteria

- Modules, affiliation changes and life events appear in order, with years and ages.
- The timeline updates when earlier choices change.
- Allow/prompt players to explain why certain choices are made.

## User-defined homebrew content

**Status:** Deferred; needs design.

Allow users to add their own setting content, including planetary context.

### Acceptance criteria

- Imported content is validated against a documented format.
- Homebrew content is visibly separate from bundled rules.
- Saved characters identify the homebrew they depend on and report it if missing.
- Needs to identify conflicts 
    - Maybe include some kind of diff / merge tool?
- Should be exportable

## Identities, titles, relationships and assets

**Status:** Deferred; needs design and rules references.

Summarize a character's alternate identities, titles, relationships and assets.

### Acceptance criteria

- Summaries reflect the character's current traits.
- Capture Rank organization, Alternate ID and implant location separately from XP installments. Apply identity and implant-slot checks to the resulting instances, not to individual awards (F08).
- Map faction grades and titles to cited tables; keep uncited mappings manual.
- Users can enter names and notes for each entry.
- Entries persist through JSON save and load.

## Equipment

**Status:** Deferred.

Let users record and purchase a character's starting equipment, such as weapons, armor and personal gear.  Need to gather rules sources, example `shrapnel` pdfs usually contain equipment and gear but have not been converted into rules markdown yet.

### Acceptance criteria

- A catalog-backed picker lists equipment with its cost and relevant game statistics.
- Starting funds and availability restrictions follow the source rules, including any effects from traits.
- Adding or removing items updates the remaining funds without affecting EXP.
- Equipment persists through JSON save and load, including incomplete characters.
- Catalog data is checked against the source books and errata, and purchases have regression tests.

**Rules source:**
- *A Time of War*, See pg. 149 to 214 (book pg. 254 to 325).
- *A Time of War Companion*, See pg. 67 to 100 (book pg. 158 to 195).

## Vehicles

**Status:** Deferred; follows Equipment, maybe Identities, titles, relationships and assets.  Need to gather rules sources.

Let users record the vehicles or BattleMechs or etc their character has access to.

### Acceptance criteria

- Eligibility and limits follow the character's Vehicle and related traits.
- A catalog-backed picker lists eligible units.
- Ownership or assignment is recorded as the source rules describe.
- Selections are flagged if later changes make them ineligible.
- Selections persist through JSON save and load.
- Ability to track customizations and history of vehicle

## Suggestions in the rules engine

**Status:** Deferred; needs design.

Add a `Suggestions` construct, structured like requirements but never enforced, that highlights options and choices supporting an archetype, starting planet or other source.

### Acceptance criteria

- `Suggestions` reuse the requirement syntax where possible, and the rule schemas are updated to match.
- Unmet suggestions never block progress, cause validation errors or change EXP.
- Any content source can supply suggestions.
- The UI prioritizes suggested options and shows why each was suggested.
- Suggestions from multiple sources are combined without duplicate options, keeping every reason.
- Every valid option stays available, and actual requirements still apply.
- Suggestions update when their source changes or is removed.
- Tests confirm that suggestions affect presentation only.

## Archetypes

**Status:** Deferred; depends on Suggestions in the rules engine.

Let players pick an archetype (for example MechWarrior, tech or scout) to guide character creation.

### Acceptance criteria

- Archetypes are defined in rules data, and each supplies its own `Suggestions`.
- Players can choose, change or clear an archetype at any point without losing selections.
- The selected archetype persists through JSON save and load.

**Rules source:** *A Time of War Companion*, See pg. 59 (book pg. 77).

## Points-only creation and era economy (F12)

**Status:** Deferred. Keep these distinct from the existing life-event calculator.

- [Points-only creation](../atow-transcripts/rules/atimeofwar/character-creation.md#points-only-character-creation-alternativeoptional): allow direct XP purchases without Life Modules, retaining prerequisite, balance and save checks. Depends on general wrap-up purchases (F11).
- Economy: apply dated currency conversions, salary and Wealth-derived resources to equipment purchases, not the character XP ledger. Track availability and unit tables with Equipment and Vehicles.
- Apply [aging](#character-aging) separately from starting XP; advancement-only effects do not modify creation awards.

## Character aging

**Status:** Deferred.

Apply the effects of age as a character's life path advances.

### Acceptance criteria

- Current age is derived from the character's starting point and life modules.
- Age-based effects are applied at the thresholds given in the source rules, including errata.
- Traits, phenotypes or other rules that modify aging are respected.
- Aging changes are shown separately from EXP purchases, with their cause.
- Changing or removing modules recalculates the effects without applying them twice.
- Prerequisites and final validation account for post-aging values.
- Age and its effects are restored correctly from saved JSON.
- Tests cover ages just before, at and after each threshold.

**Rules source:** *A Time of War*, See table at top of pg. 218 (book pg. 333).

## Starting planet

**Status:** Deferred; depends on Suggestions in the rules engine.

Let players choose a starting planet and use its history to suggest options. Sarna.net is a possible data source.

### Acceptance criteria

- Sarna.net reuse terms, attribution and data access are reviewed before any data is bundled.
- Available planets and their affiliation reflect the character's starting year.
- Planet data is stored with the app in a documented format, with sources recorded, so no live requests are needed.
- Planet data supplies `Suggestions` for languages, interests, careers and affiliations.
- Players can skip the planet, enter a custom one or change it without losing selections.
- Gaps or uncertain data are shown as unknown rather than guessed.
- The planet persists through JSON save and load.

## GM override for disabled options

**Status:** Deferred; needs design.

Let players select an option that is disabled by unmet requirements when their GM allows it.

### Acceptance criteria

- Disabled options show which requirements are unmet and offer an explicit override action.
- Using an override requires confirmation that the GM approved it, with an optional note.
- An override applies only to the selected option and the requirements it was granted for.
- XP costs and other effects still apply.
- Overridden choices are clearly marked in the character summary and exports.
- Final validation lists overrides separately instead of reporting them as errors.
- A new unmet requirement is flagged until it is also approved.
- Removing the choice or override restores normal validation.
- Overrides and notes persist through JSON save and load.

## GM campaign requirements

**Status:** Deferred; needs design.

Before or at Stage 0, let players import a file of requirements set by their GM, such as a fixed start year, maximum age, or required and disallowed traits.

### Acceptance criteria

- A documented, versioned file format reuses the rules engine's requirement syntax where possible.
- Importing is optional, and invalid or unsupported files are rejected with a clear reason.
- Players can review the GM's requirements before and during character creation.
- Fixed values are applied, disallowed options are disabled and unmet requirements are shown with their source.
- Requirements that can be met later, such as a required trait, only block final validation.
- Importing into an existing character flags conflicts without removing selections.
- Contradictory requirements are reported.
- The requirements persist through JSON save and load.

## GM requirements builder

**Status:** Deferred; depends on GM campaign requirements.

Provide a visual tool for GMs to create and edit requirement files without writing JSON.

### Acceptance criteria

- Catalog-backed pickers cover start year, maximum age, traits and other supported requirements.
- Invalid values and contradictions are flagged while editing.
- A readable summary shows what players will be held to.
- Files can be exported and reopened without losing information.

## NPC and organization details

**Status:** Deferred; depends on Identities, titles, relationships and assets.

Some traits, such as In For Life and Dependents, imply people or organizations in the game world. Let players outline them for the GM, or leave them for the GM to create.

### Acceptance criteria

- All traits that imply an NPC or organization are identified and listed, with source references.
- Each listed trait defines which details to collect, based on the source rules.
- Players can fill in the details or mark them for the GM to decide.
- Entries link to the relevant trait and, where applicable, identity.
- Sarna.net may supply suggestions, subject to the same licensing review and source recording as planet data.
- Players can also enter their own NPCs and organizations.
- Changing or removing a trait flags its entries without silently deleting them.
- Missing details are listed for the GM but do not block completion unless required.
- Entries persist through JSON save and load and appear in exports.

## In-universe medical chart

**Status:** Deferred; depends on Printable character dossier export and Life-path timeline.

Add a flavorful in-universe medical chart to the character's personal file, tracking their conditions and identifying details.

### Acceptance criteria

- The chart appears as a section of the character dossier.
- Phenotype, relevant traits, vitals and age effects are filled in from character data.
- Users can track damage, fatigue, compulsions, prosthetics and mutations according to the source rules.
- Users can record descriptive details such as hair color, eye color and scars.
- Manual entries never grant traits or change EXP, and conflicts with traits are flagged.
- Dated conditions and injuries can appear on the life-path timeline.
- Unknown fields can be left blank.
- The chart persists through JSON save and load and can be included in or left out of exports.

## Affiliation color themes/schemes

**Status:** Deferred.

Offer color schemes for the app, with the default matching the colors of the character's affiliation.

### Acceptance criteria

- Each bundled affiliation has a theme based on its recognized colors, and new affiliations can define their own.
- The theme updates when the character's affiliation changes.
- A neutral theme is used when there is no affiliation or no theme for it.
- Players can choose a different theme or turn affiliation matching off.
- Themes keep text and controls readable, meeting WCAG AA contrast.
- Disabled, suggested and overridden options remain distinguishable without relying on color alone.
- The player's theme choice persists through JSON save and load.

## Life-path branching

**Status:** Deferred.

Let players try alternative life paths and compare them.

### Acceptance criteria

- A character can be branched from any life-path stage.
- Changes to one branch do not affect others.
- Branches can be compared side by side, including stats, skills, traits and EXP.
- Choices can be undone and redone.

## Goal planner

**Status:** Deferred; needs design.  Would probably depend on Suggestions in the rules engine. 

Show which life paths can reach a player's chosen traits or skill levels.  These would be distinct and specific from archtype or GM Requirements as they are more player specific goals.

### Acceptance criteria

- Players can set one or more targets.
- Suggested paths satisfy current requirements and EXP limits.
- Unreachable targets are explained.
- Applying a suggestion requires confirmation.

## Explain this number

**Status:** Deferred.

Show how each stat, skill and EXP total was calculated.

### Acceptance criteria

- Each value lists its sources and adjustments.
- The listed amounts add up to the displayed value.
- Explanations update when choices change.

## Autosave and character library

**Status:** Deferred.

Use persistent browser storage to resume an unfinished character on the next visit. Reuse the current draft format and restore flow. Support multiple characters in the browser.

### Acceptance criteria

- Changes are saved automatically, including incomplete choices.
- Reloading the page or reopening the app in the same browser profile automatically restores the last active draft, including the current stage and any restoration notices.
- Characters can be created, renamed, duplicated and deleted, with confirmation before deletion.
- Storage failures are reported.
- JSON export remains available as a backup.

## Mobile and accessibility

**Status:** Deferred.

Make character creation usable on small screens and with assistive technology.

### Acceptance criteria

- All workflows work on phone-sized screens.
- All controls work by keyboard and are labeled for screen readers.
- Pages meet WCAG AA.

## Guided random generation

**Status:** Deferred.

Randomly fill some or all of a character's choices.  Would really like it if it respected things like suggestions from archtype and such.  This could also be very useful for named NPC generation.

### Acceptance criteria

- Players can lock choices before generating.
- Results satisfy active requirements and EXP limits.
- Generation can be undone.

## Glossary and source references

**Status:** Deferred.  Partly exists via the citation values in json.

Explain setting terms and point to the relevant books.

### Acceptance criteria

- Terms have short original definitions.
- Options list book and page references.
- Book text is not reproduced.

## Name generator

**Status:** Deferred.

Suggest names and callsigns that fit the character.

### Acceptance criteria

- Suggestions reflect affiliation and, where data exists, planet.
- Players can reroll, edit or ignore them.
- Existing names are never replaced without confirmation.

## Background writer

**Status:** Deferred; needs design.

Draft a biography from the character's life path.

### Acceptance criteria

- The draft matches the recorded choices and events.
- Players can edit it.
- Regenerating does not overwrite edits without confirmation.
- Having it use multiple pre-canned 

## Campaign EXP ledger

**Status:** Deferred.

Track EXP awards and spending after character creation.

### Acceptance criteria

- Awards and purchases record a date or session and a note.
- Purchases follow advancement rules and available EXP.
- Entries can be corrected while keeping the balance accurate.
- The ledger persists through JSON save and load.

## Career log

**Status:** Deferred; depends on Life-path timeline.

Record the character's arc during a campaign.

### Acceptance criteria

- Players can log missions, ranks, awards, injuries and reputation.
- Entries appear on the timeline.
- Entries persist through JSON save and load.

## Play sheet

**Status:** Deferred.

Provide a compact view for use during sessions.

### Acceptance criteria

- Common rolls, damage and fatigue are visible at a glance.
- Condition tracking shares data with the medical chart, if present.
- An optional dice roller shows each die and modifier.


## Consistent domain-model naming

**Status:** Deferred.

Standardize file and class naming across the extracted naked-object domain models and their specs.

### Acceptance criteria

- Domain-model filenames follow one convention (either domain names like `schooling.ts`, `aff-choice.ts`, `field-picks.ts` or a uniform suffix, rather than mixing `*-model.ts` with plain domain names).
- Stage and choice model class names follow a consistent convention (e.g., `Stage`, `Stage0`, `ModuleStage`, `WrapUp` vs. `*Choice`).
- All imports and spec filenames match the chosen convention, and the full test suite passes.


## Review the development environment and tooling

**Status:** Deferred.

Compare these candidates with existing tools and tests. Start with Playwright and seeded character generation.

- Evaluate Playwright for cross-browser character creation and save/restore tests.
- Assess Lighthouse for performance and mobile usability, axe-core for accessibility regressions and Storybook for isolated Angular component tests.
- Consider Figma for printable dossiers and responsive life-path timelines, and Miro for mapping faction transitions and decision trees.
- Review whether custom skills or scripts would help with these checks:
  - Generate characters with `RngService` and record seeds that reproduce dead ends or invalid choices.
  - Find unreachable modules, contradictory prerequisites and orphaned references.
  - Flag unexplained availability gaps and conflicting timeline events for source review.
  - Validate homebrew and alternate settings independently of bundled BattleTech data.

### Acceptance criteria

- Document which needs existing tools cover and which candidates warrant a trial, including maintenance costs and private-source handling.
- Identify a reproducible test case for each proposed trial. Obtain approval before installing tools or adding dependencies.
