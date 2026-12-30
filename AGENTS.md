# AGENTS.md

Browser-based life-path character generator for *BattleTech: A Time of War*
(Angular 22, TypeScript, Vitest). Features, commands and deployment: [README.md](./README.md).

## Layout
- `src/rules/*.json`: bundled game data. `src/rules/schema/*.schema.json` is generated.
- `src/app/rules-engine/`: rule evaluation, XP, life events, catalog. Rules logic goes here, not in components.
- `src/app/character/`: character model and save/load (`saved.ts`).
- `src/app/chargen/`: stage, module, affiliation and character UI.
- `src/app/utils/`: pipes, exp components, `RngService` (seedable).
- `src/app/testing/`: shared test helpers.
- [Rules fixtures](src/app/rules-engine/testing/fixtures.ts): shared catalog, invented setting and rules providers.
- `tools/`: verification scripts (`*.mts`).
- `RULES-AUDIT.md`, `RULES-AUDIT-INVENTORY.md`, `RULES-HANDOFF.md`: findings, coverage, current work. `BACKLOG.md`: deferred features.
- `../atow-transcripts` (private, unpublished sibling repo): source rules transcripts, source PDFs, and PDF/transcription skills (`pdf-inspection`, `rules-transcription`, `split-rules-markdown`). Never copy source PDFs, large verbatim text, or transcript/PDF skills into `atow-chargen`. If it's missing, stop and ask; don't rely on memory of the rules.
- **Multi-root workspace (`../atow-local.code-workspace`):** `atow-chargen` is one sibling repo alongside `atow-transcripts` (and any future projects such as homebrew). Never place files, skills, or tools in `atow-chargen` merely because it is the active workspace/CWD; put each artifact in the repo that owns its domain.

## Commands
- `npm ci`, `npm start`
- One spec: `npm run ng -- test --watch=false --include=<spec-path>`
- All tests: `npm run ng -- test --watch=false`
- Iterating: `npm run rules:verify -- --changed`. Before finishing: `npm run rules:verify` (full).
- `npm run rules:schema` after schema-relevant data or code changes.
- `npm run roundtrip-characters` after save/restore changes.

## Test fixtures
- Follow [Choosing test fixtures](README.md#choosing-test-fixtures). Default to `testWorld` via `provideTestRules()` in Angular or `testRules()` outside it; use smaller fixtures when sufficient.
- Override only what a scenario needs. Never mutate shared data. Use `bundledRules` explicitly when the actual definitions are part of the assertion; don't replace source coverage with invented examples.

## Rules work
- Transcripts are supplied evidence, not verified print. Don't guess; keep source conflicts and manual-review flags rather than inventing classifications or dates.
- Continuity: when sources conflict or are silent on whether an option is available, assume its state remains unchanged from its last timeline event (if enabled, it stays enabled; if disabled, it stays disabled) until a later cited timeline event overrides it. If not found in supplied sources, `sarna.net` and `battletech.com/forums` may be referenced as secondary evidence.
- Timeline & eras: apply rules in in-universe timeline order by year; an era only describes where in the timeline a campaign's start year falls, not a separate mode or setting.
- Campaign year vs. timeline: campaign year does not control timeline availability or overrides; evaluate timeline state by the relevant in-universe date (not campaign year).
- When an item is deferred or blocked, do not consider it as open for deciding what to do for an audit unless told to do otherwise.
- For audit or correction work, follow `.agents/skills/rules-audit/SKILL.md`.
- Test first: write a failing regression from the source before changing behavior. Cover the year or age before, at and after each cutoff; assert actual awards and exclusions, not just totals.
- A confirmed transcription error is corrected in the transcript Markdown as well as app data. Update `RULES-AUDIT.md` and `RULES-HANDOFF.md`, keeping partial status where gaps remain.
- Don't paste large verbatim rulebook text into the repo.

## Saves
Pre-release (`0.x`): only the current save/draft format is supported. No migrations, shims, legacy tests, restore handling for removed options, or conversion flows. Don't keep old option keys, indexes or pick formats (or append entries) for old saves; reorder or replace when that gives the better design. `RULES-HANDOFF.md` entries about preserved indexes or legacy handling record past work, not a pattern.

Restoration notices for incomplete characters or unavailable choices are a supported feature; keep them and keep current-format round-trips working. Don't remove existing legacy handling as a side effect of other work. Revisit this policy before leaving `0.x`.

## Design approach
Fit changes into existing structures; unify and simplify rather than extend.
- Before adding a type, selector, validator, component or data shape, look in `rules-engine/`, `utils/` and `testing/`. Extend or generalize what exists.
- Model rules with existing data shapes in `src/rules/` (tags, prerequisites, `Or`/pick, parameters). A new schema concept needs a reason data alone can't express the rule.
- Keep UI and components setting-agnostic: core, universal mechanics (timeline evaluation, XP ledger, prerequisites, stage progression, life events, save/restore) belong in the engine/UI, while all world, timeline, era, alternate-history, parallel-setting, and house rules belong in `src/rules/*.json` (`PDF -> Markdown -> JSON`) so rule packs can be forked on any year boundary or swapped/imported/exported without hardcoding setting entities in components.
- Similar cases (e.g. another "N distinct picks from held Fields") share one implementation; fold second and third copies together.
- Prefer removing or merging code to adding it. Don't add options or flexibility the rule doesn't require.
- Don't abstract a single case; share once a second real use exists.
- Scope refactors to what the task touches. Propose wider cleanups in `BACKLOG.md`.
- Display data objects via [pipes](https://angular.dev/guide/templates/pipes).
- Handle update [reactively](https://rxjs.dev/guide/overview).
- Follow these principles:
    - [Test Driven Design](https://en.wikipedia.org/wiki/Test-driven_development)
    - [Design by Contract](https://en.wikipedia.org/wiki/Design_by_contract)
    - [Fluent interfaces](https://en.wikipedia.org/wiki/Fluent_interface)
    - [Offensive programming](https://en.wikipedia.org/wiki/Offensive_programming)
    - [Uniform access principle](https://en.wikipedia.org/wiki/Uniform_access_principle)
    - [Composition over inheritance](https://en.wikipedia.org/wiki/Composition_over_inheritance)
    - [Naked objects](https://en.wikipedia.org/wiki/Naked_objects)

## Comments
Match existing style: short `/** */` on exported types and functions, sparse line comments.
- Explain why, not what; remove any comment that explains what instead of why unless the block is nontrivial, and do not add useless comments.
- Where code or data implements a specific rule, cite the source, e.g. `// Core p. 70: apply once, before option cutoffs.` Cite only pages the source states; never invent one. Otherwise cite the transcript heading, not line numbers (they go stale). Note ambiguous or conflicting sources. In data, use the `Citation` field (`{ Book, Page }`, book ids from `books.json`).
- Doc comments on exported types, functions and rules-engine helpers: one or two lines, using rulebook terms (XP, Field, Pick). Skip trivial private code.
- Keep comments true; update or delete them with the code. No commented-out code.
- Describe the code as it is. No history or task narration ("added for M20", "previously X"); that belongs in the commit or handoff.
- Test comments say what rule is pinned and its source, not the steps.
- `TODO` marks deferred judgment: a possible refactor or analysis that isn't backlog work but is worth weighing when someone is in that code. State the question and when it becomes worth acting on. When you touch code with a TODO, check it's still valid: resolve it if your change would otherwise worsen it or the fix is small and in scope, update it if out of date, delete it if it no longer applies. Real follow-up work goes in `BACKLOG.md` or the audit. No `"TODO"` values in `src/rules/` (a test enforces this for affiliations).

## Boundaries
- Use the GitHub plugin for remote requests when supported; use standalone `C:\Program Files\GitHub CLI\gh.exe` (with elevation on Windows) for `gh project` commands, as the plugin token lacks `project` scope. For GitHub operations that require remote Git on this Windows machine, request elevation on the first attempt. Sandboxed Git cannot access Windows Credential Manager and may flash a sign-in prompt. Keep local Git commands sandboxed.
- GitHub tracking uses SemVer milestones (`v0.0.2`, `v0.1.0`, `v1.0.0`) and Projects (`ATOW Chargen Roadmap` `#1`, `ATOW Rules Audit` `#2`).
- Windows development runs directly on Node.js and Edge/Chrome without Docker. Run `npm run sync:mcp` after editing `.antigravity/mcp.json` to update `.mcp.json`, `.codex/config.toml`, and `.vscode/mcp.json`.
- Don't run `npm run publish`, `ghpage`, `cleanup` or `copy` (they deploy or delete output; Windows PowerShell).
- Don't edit generated files: `src/rules/schema/` (use `rules:schema`) or `docs/` (published site build, written by `copy`).
- Ask before adding dependencies, installing new tools/MCP servers, changing the rules schema shape, or editing CI or `.github/`. Always exhaust already-installed tools first; only propose actively maintained, non-deprecated tools from major trusted sources (e.g., Microsoft, Google, official vendors), never unvetted third-party repos, and never install or assume a new tool should be tried without explicit user permission.
- Review-only requests (including `.codex/agents/*`): report findings, don't edit.

## Conventions
- `.editorconfig`: 2-space indent, UTF-8, final newline, single quotes in `.ts`.
- `tools/*.mts` run via type stripping: no enums, namespaces or parameter properties.
- Inject randomness via `RngService` so tests are deterministic.
- Put an empty line between tests, properties function definitions, and class definitions.
- Prefer the following:
    - `git mv` for moves and renames; avoid delete-and-recreate. If files were already moved, stage only the affected paths and verify with `git diff --cached --name-status -M`.
    - preserve immutability where possible.
    - using algebraic data types to make illegal state unrepresentable.
    - keep the functions simple; move complexity to the datatypes.
    - consider [Creating Types from Types](https://www.typescriptlang.org/docs/handbook/2/types-from-types.html).
    - write code that is easy to change.
- Avoid the following:
    - `as` keyword and hard casting types in general, reserve only for very specific boundry conditions.
    - `any` type should be considered as a bug in waiting.
    - `object` type; its not much different than `any`, try using an *object literal*.
    - `string` type when a *string literal* or *template literal*.

## Reporting
Keep all replies terse and direct; omit filler. When explaining something, use a pithy metaphor, quote, proverb, or well-known saying (this part does not need to be terse). For non-trivial changes (skip typos, formatting, boilerplate, generated code, etc), summarize concisely:
- Commands run and results.
- Existing code, types, shapes or fixtures reused; for anything new, one sentence on why an existing one couldn't be extended.
- Unresolved source evidence or manual-review items.
- Recommended next batch of work.
