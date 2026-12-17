# A Time of War Character Generator

A browser-based life-path character generator for *BattleTech: A Time of War*.

**[Try it](https://aerollen.github.io/atow-chargen/)** · [Wiki](https://github.com/aerollen/atow-chargen/wiki) · [Report a bug](https://github.com/aerollen/atow-chargen/issues) · [Forum discussion](https://www.battletech.com/forums/index.php/topic,92119.0.html)

New here? You don't need to be a developer to help. [Report bugs or rule issues](https://github.com/aerollen/atow-chargen/issues), or [join GitHub Discussions](https://github.com/aerollen/atow-chargen/discussions) to ask questions, share ideas, and talk about your experience with the generator.

## Features

- Year-aware affiliations, subaffiliations, castes, childhood modules, higher education, and real-life stages.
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
| `npm run watch` | Rebuild development output on changes. |
| `npm test -- --watch=false` | One-shot Vitest run with coverage through Angular. |
| `npm run ng -- test --watch=false` | CI-style unit tests without coverage. |
| `npm run rules:schema` | Regenerate committed rule schemas after schema-relevant data changes. |
| `npm run ng -- build --configuration production --base-href /atow-chargen/` | Production build for the project's GitHub Pages path. |

VS Code includes tasks for `npm: start` (supporting the browser launch configuration) and `npm: test` (one-shot test run).

For setup, CI, and publishing details, see [Development](https://github.com/aerollen/atow-chargen/wiki/Development). For game-data changes, see [Rules authoring](https://github.com/aerollen/atow-chargen/wiki/Rules-authoring).

### Contributor skills

- [rules-audit](.agents/skills/rules-audit/SKILL.md) — check a finding against source evidence and test corrections. [Audit guide](https://github.com/aerollen/atow-chargen/wiki/Rules-audit-skill)
- [run-app](.claude/skills/run-app/SKILL.md) — run a Docker-based browser smoke test and inspect screenshots. [Browser guide](https://github.com/aerollen/atow-chargen/wiki/Run-app-skill)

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
