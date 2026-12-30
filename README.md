# A Time of War Character Generator

A browser-based life-path character generator for *BattleTech: A Time of War*.

**[Try it](https://aerollen.github.io/atow-chargen/)** · [Wiki](https://github.com/aerollen/atow-chargen/wiki) · [Report a bug](https://github.com/aerollen/atow-chargen/issues) · [Forum discussion](https://www.battletech.com/forums/index.php/topic,92119.0.html)

New here? You don't need to be a developer to help. [Report bugs or rule issues](https://github.com/aerollen/atow-chargen/issues), or [join GitHub Discussions](https://github.com/aerollen/atow-chargen/discussions) to ask questions, share ideas, and talk about your experience with the generator.

## Features

- Year-aware affiliations, subaffiliations, castes, childhood modules, higher education, and real-life stages.
- Core life-path mechanics live in the setting-agnostic rules engine, while world, timeline, era, and house/alternate-history rules live in `src/rules/*.json` so campaigns can start on any boundary year or swap rule packs.
- Bundled affiliations: Capellan Confederation, Draconis Combine, Federated Suns, Free Rasalhague Republic and Lyran Alliance (3076 only), Homeworld Clans, and Invading Clans.
- ProtoMech Field and pilot training prerequisites distinguish EI Neural Implants from prosthetics and unspecified implants.
- Parameterized stats, flexible XP allocation, affiliation changes, and random life events.
- Aggregate XP and prerequisites, birth-phenotype handling, Natural Aptitude purchases, and wrap-up adjustments/optimization.
- JSON save and load—including incomplete characters and wrap-up adjustments—with restoration notices.
- Choose Enlisted or Officer in the character summary to see the general grade for your Rank TP. Officer Training requires Officer and at least +4 Rank TP (O1).
- Tour of Duty, Covert Operations, To Serve and Protect, Solaris VII Games and ComStar/Word of Blake Service list eligible Field skills. Service allows any four distinct skills without a Field. Civilian Job narrows later picks to Fields shared by earlier picks. If Field records are incomplete, check membership manually.
- For Organized Crime, enter the syndicate and its language together. Confirm they fit the displayed affiliation to apply both awards. Each repeat has its own selection.

See the [Wiki](https://github.com/aerollen/atow-chargen/wiki) for the character-generation workflow and [Troubleshooting](https://github.com/aerollen/atow-chargen/wiki/Troubleshooting) for common questions.

## Development

CI uses Node 22 and npm 11.21.3. Use a Node version supported by the installed Angular CLI (`^22.22.3 || ^24.15.0 || >=26.0.0`).

```sh
npm ci
npm start
```

Open the address printed by the CLI, normally `http://127.0.0.1:4200/`.

| Command | Purpose |
| --- | --- |
| `npm run build` | Development build in `dist/atow-chargen/browser`. |
| `npm run build:production` | Validate bundled rules and create an optimized production build. |
| `npm run watch` | Rebuild development output on changes. |
| `npm test -- --watch=false` | One-shot Vitest run with coverage through Angular. |
| `npm run ng -- test --watch=false` | CI-style unit tests without coverage. |
| `npm run rules:schema` | Regenerate committed rule schemas after schema-relevant data changes. |
| `npm run rules:validate` | Check committed schemas for drift and validate the bundled JSON against them. |
| `npm run check-timelines` | Validate event order and required keys; flag availability gaps and overlapping campaign profiles. |
| `npm run check-audit` | Enforce audit ID/inventory sync and transcript links; surface JSON follow-up notes and `Page: 0` placeholders. |
| `npm run check-transcript-sync` | Compare `Module Cost` and `Category \| Details` fixed XP rows across `../atow-transcripts/rules/` against `src/rules/affiliations.json`. |
| `npm run roundtrip-characters` | Run the character persistence scenarios, including bundled origins, adapted Sibko data and save/load fixtures. |
| `npm run rules:inventory` | Check references, overlay use and documented data counts. |
| `npm run rules:verify` | Check schema freshness, types, tool tests, timelines, audit and inventory, then run all application tests and a production build. |
| `npm run rules:verify -- --changed` | Keep the shared checks, but run only changed Angular specs and matching sibling specs for staged, unstaged and untracked files. Skip the production build. |
| `npm run rules:verify -- --since HEAD~1` | Same focused checks, including changes since the specified Git ref (here, the last commit plus local edits). |
| `npm run build:production -- --base-href /atow-chargen/` | Production build for the project's GitHub Pages path. |

The npm start, watch and build scripts validate bundled rules before Angular starts. Direct Angular CLI builds and incremental rebuilds skip this check. Run `npm run rules:validate` after editing rules during a watch session. The browser loads the saved-character validator on the first file import.

`npm run build` and `npm run build:production` generate a compact rules module with shared constants for repeated JSON values. Treat bundled data as immutable. Edit the source JSON, not the ignored build output. Full verification checks the generated data against the source and runs Angular tests with the compact module. Watch, serve and plain Angular CLI builds read the JSON directly.

Focused runs do not trace dependencies. If no specs match, source changes run all Angular tests; other changes skip Angular tests. Use full verification for shared rules and data changes.

VS Code includes tasks for `npm: start` (supporting the Microsoft Edge `pwa-msedge` launch configuration) and `npm: test` (one-shot test run), plus extension recommendations in [.vscode/extensions.json](.vscode/extensions.json). Workspace MCP configs ([.vscode/mcp.json](.vscode/mcp.json) and [.mcp.json](.mcp.json)) expose `angular-cli` and `chrome-devtools` ([tools/mcp-browser.mts](tools/mcp-browser.mts)), which launches Microsoft Edge when installed or falls back to Chrome auto-discovery via `npx -y chrome-devtools-mcp@latest --isolated` (requires Edge or Chrome installed locally).

For setup, CI, and publishing details, see [Development](https://github.com/aerollen/atow-chargen/wiki/Development). For game-data changes, see [Rules authoring](https://github.com/aerollen/atow-chargen/wiki/Rules-authoring).

Use `npm run --silent check-timelines -- --json` or `npm run --silent check-audit -- --json` for structured reports. The round-trip suite uses Angular's `--reporters=json` option. Warnings do not fail verification.

The [transcript checks](https://github.com/BobRollenhagen/atow-transcripts#read-only-checks) also cover source identities, documentation links and shared agent definitions across sibling checkouts.

### Reusing rules

- After `Remove`, use `{"From":2951,"Restore":2788}` to bring back the definition effective in 2788, including any prior changes. The source year must be earlier and available. Use `Add` for a different definition.
- Within a module or school's XP list, use `{"If":{"Tag":"location:clan"},"Experience":[...]}` for consecutive awards with the same condition. Each award keeps its position and any additional condition. Field insertion indexes count individual awards, not groups. Groups cannot nest.

### Choosing test fixtures

Use the [shared rules fixtures](src/app/rules-engine/testing/fixtures.ts) for behavior tests whenever possible. Choose per test, not per file: **would the assertion still matter if the setting changed?** If so, prefer invented data.

| What the test needs | Use |
| --- | --- |
| Angular component or pipe with rules | `providers: [provideTestRules()]`; use `TestBed.inject(RulesService)` when the test needs the same instance. |
| Rules without Angular | `testRules()`. Both helpers default to `testWorld`, the small invented setting. |
| Just a catalog or minimal rule files | `testCatalog` or `testRulesFiles`. Pure logic that needs neither can use direct inputs. |
| A specific published rule, bundled definition, or real character path | `bundledRules` explicitly, e.g. `provideTestRules(bundledRules)`. Keep source and bundled-data regressions tied to the real definitions. |

For a missing scenario, override only the relevant parts of `testWorld` or clone it before editing nested data. Never mutate shared fixtures. Pass the same files to the rules helper and `year(value, files)`. Keep one-off definitions local; share them when another test needs them. See the [wrap-up progression tests](src/app/chargen/stages/wrap-up-step/wrap-up-step.component.spec.ts) for examples.

### Contributor skills

- [rules-audit](.agents/skills/rules-audit/SKILL.md) — check a finding against source evidence and test corrections. [Audit guide](https://github.com/aerollen/atow-chargen/wiki/Rules-audit-skill)
- [run-app](.claude/skills/run-app/SKILL.md) — run a Docker-based browser smoke test and inspect screenshots. [Browser guide](https://github.com/aerollen/atow-chargen/wiki/Run-app-skill)

### Codex review agents

- [rules-verifier](.codex/agents/rules-verifier.toml) compares a rule with generator behavior. Keep both repositories side by side for cross-checks.
- [regression-auditor](.codex/agents/regression-auditor.toml) finds missing tests and suggests concrete assertions.
- [rules-architect](.codex/agents/rules-architect.toml) reviews rule design and opportunities to reuse existing logic.
- [historical-consistency](.codex/agents/historical-consistency.toml) checks era boundaries, faction transitions and source conflicts.
- [character-playtester](.codex/agents/character-playtester.toml) checks character creation and save/restore in a local browser.
- [documentation-curator](.codex/agents/documentation-curator.toml) checks documentation and sibling wiki pages against current behavior.

Example: “Use the regression-auditor subagent to review save and restore coverage for the changed picker.” Reviewers report findings without editing.

### Versioning

This project uses [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`), tracked in [package.json](package.json) and GitHub milestones:

- **`0.x.y` (pre-release):** `0.0.x` for bug fixes, rules-audit corrections, and tooling updates; `0.x.0` for new features or save/schema changes before `1.0.0`.
- **`1.0.0+` (stable):** `MAJOR` for breaking changes to the saved-character format or rules-pack schema, `MINOR` for backwards-compatible features or rules packs, and `PATCH` for fixes.

### Deployment

`npm run publish` runs `cleanup`, `build`, `copy`, and `ghpage` (`ng deploy --base-href=/atow-chargen/`) sequentially, stopping on failure. `cleanup` deletes generated contents under `dist` and `docs`; both `cleanup` and `copy` require Windows PowerShell. Run `npm run publish` only when updating the hosted site.

## Contributions

Feedback on bugs and rule accuracy is welcome. Include the character's relevant years and choices, expected versus observed behavior, and book/page/printing plus errata references for rule corrections.

Prefer shared functionality, focused regression tests for behavior changes, and clear explanations of the approach and checks performed. AI-assisted contributions are welcome when their changes and PR descriptions remain clear and reviewable.

## Longer-term ideas

- User-defined homebrew and planetary context, such as suggested homeworld languages.
- Alternative identities, titles, and relationship/asset summaries.
- A narrative timeline highlighting important events.
- In-universe dossiers, CVs, and profile-style character exports.
