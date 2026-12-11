# A Time of War Character Generator

A browser-based life-path character generator for *BattleTech: A Time of War*. Under development; rules coverage and finishing features are incomplete.

**[Try it](https://aerollen.github.io/atow-chargen/)** · [Wiki](https://github.com/aerollen/atow-chargen/wiki) · [Report a bug](https://github.com/aerollen/atow-chargen/issues) · [Forum discussion](https://www.battletech.com/forums/index.php/topic,92119.0.html)

New here? You don't need to be a developer to help. [Report bugs, incorrect rules, or missing content](https://github.com/aerollen/atow-chargen/issues), or [join GitHub Discussions](https://github.com/aerollen/atow-chargen/discussions) to ask questions, share ideas, and talk about your experience with the generator.

## Current features

- Year-aware affiliations, subaffiliations, childhood modules, higher education, and real-life stages.
- Bundled affiliations: Capellan Confederation, Draconis Combine, and Federated Suns. This does not imply complete coverage of every era or sourcebook.
- Parameterized stats, flexible XP allocation, affiliation changes, and random life events.
- Aggregate XP and prerequisites, birth-phenotype handling, and wrap-up adjustments/optimization.
- JSON save/load, including incomplete characters and wrap-up adjustments, with restoration warnings.

The hosted app may lag behind source changes. See [Home](https://github.com/aerollen/atow-chargen/wiki) for the workflow and [Troubleshooting](https://github.com/aerollen/atow-chargen/wiki/Troubleshooting) for common questions.

## Known limitations

New-trait purchases during wrap-up and complete specialty transaction costs/skill identity are deferred; see [BACKLOG.md](./BACKLOG.md). Archetype selection is stored, but comprehensive archetype-driven choices and event behavior should not be assumed. Additional affiliations and rules remain to be implemented.

## Development

CI uses Node 22 and npm 11.21.3. Use a Node patch supported by the installed Angular CLI; the current toolchain declares `^22.22.3 || ^24.15.0 || >=26.0.0`.

```sh
npm ci
npm start
```

Open the address printed by the CLI, normally http://127.0.0.1:4200/.

| Command | Purpose |
| --- | --- |
| `npm run build` | Development build in `dist/atow-chargen/browser`. |
| `npm run watch` | Rebuild development output on changes. |
| `npm test -- --watch=false` | One-shot Vitest run with coverage through Angular. |
| `npm run ng -- test --watch=false` | CI-style unit tests without requesting coverage. |
| `npm run rules:schema` | Regenerate committed rule schemas after schema-relevant data changes. |
| `npm run ng -- build --configuration production --base-href /atow-chargen/` | Production build for the project's Pages path. |

VS Code's `npm: start` task supports the browser launch configuration; `npm: test` runs once. There is no configured E2E target or Karma browser-debug server.

For setup, CI, and publishing details, see [Development](https://github.com/aerollen/atow-chargen/wiki/Development). For game-data changes, see [Rules authoring](https://github.com/aerollen/atow-chargen/wiki/Rules-authoring).

### Deployment

`npm run publish` runs cleanup, build, copy, and GitHub Pages deployment sequentially, stopping on failure. Cleanup deletes generated contents under `dist` and `docs`; the cleanup/copy scripts require Windows PowerShell. Run publishing only when intending to update hosted content. The copy step uses the development build; the deploy builder may use different settings.

## Contributions

Feedback on bugs and incorrect rules is welcome. Include the character's relevant years/choices, expected versus observed behavior, and book/page/printing plus errata references for rule corrections.

Prefer shared functionality, focused regression tests for behavior changes, and clear explanations of the approach and checks performed. AI-assisted contributions are welcome when their changes and PR descriptions remain understandable.

Choices tagged `rule:gm-permission` require GM permission in the source rules. The tag is informational: the generator does not request or verify approval, and choosing the option remains the player's responsibility.

Era tags define inclusive `Years` ranges. A tag requirement selects the `birth`, `module`, or `campaign` year using `Year`; missing years leave the requirement unresolved. Era checks compose with ordinary `Or` and `If` conditions.

## Longer-term ideas

These are goals, not implemented features:

- User-defined homebrew and planetary context, such as suggested homeworld languages.
- Alternative identities, titles, and relationship/asset summaries.
- A narrative timeline highlighting important events.
- In-universe dossiers, CVs, and profile-style character exports.
