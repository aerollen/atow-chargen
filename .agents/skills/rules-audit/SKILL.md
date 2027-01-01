---
name: rules-audit
description: Resume the ATOW rules handoff, investigate a finding, or correct character-generation data and behavior against source transcripts.
---

# ATOW rules audit

Work from the repository root. For review-only requests, report findings without editing.

## Establish the rule

- Check status and recent commits here and in ../atow-transcripts when resuming. Read the current scope and next work in [the handoff](../../../RULES-HANDOFF.md). Look up the requested IDs in [the audit](../../../RULES-AUDIT.md) and [source inventory](../../../RULES-AUDIT-INVENTORY.md). Check completed notes and current tests before reopening historical findings.
- Locate the relevant passage and exceptions in the sibling transcripts. Prefer a direct heading link to the owning passage. Review affected application data, tests, audit records and wiki citations when a source changes. A valid overview link may no longer contain the cited rule. Treat transcripts as supplied evidence, not verified print. Preserve conflicts and manual checks rather than inventing classifications or dates. If reliable evidence confirms a transcription error, correct the saved Markdown as well as affected application data.
- Distinguish presence, schema validity, actual selectability and source correctness. For example, injecting a faction tag proves a conditional award, not that a player can select that origin.
- Before marking a rule source-blocked, check the relevant book, exceptions, supplied errata and [publisher errata catalog](https://battletech.com/downloads/). When transcripts are ambiguous, check the original page for birth, campaign or stage timing. Pursue available leads on [Sarna](https://www.sarna.net/) and the [BattleTech forums](https://battletech.com/forums/) as secondary evidence. Apply rules in in-universe timeline order by year (era only marks where a campaign's start year falls, and campaign year must not control timeline availability). Under continuity, when sources conflict or are silent on availability, keep an option's state unchanged from its last timeline event (enabled stays enabled; disabled stays disabled) until a later cited timeline event overrides it; mark only facts still unresolved after checking available evidence as blocked. Record versions checked, conflicting evidence and the specific missing fact. A historical event is not necessarily a picker cutoff or an XP rule.
- Separate blocked subrules from actionable work. Missing inputs or validation are implementation gaps. When rechecking a finding, reconcile its inventory rows and next-work notes with current data and tests; do not close the whole finding on historical evidence alone.

## Correct and verify

Before creating or editing rules Markdown, read and follow the sibling repository's [rules-transcription skill](../../../../atow-transcripts/.agents/skills/rules-transcription/SKILL.md). It owns transcript formatting, integration and verification.

Run `npm run rules:inventory` when changing bundled data or audit counts. Check drift against the current inventory table, not historical notes. Uncited books may represent planned coverage.

- Write a failing regression from the source before changing behavior. Exercise the relevant year or age immediately before, at and after a cutoff; distinguish campaign, birth and stage dates. Assert actual awards and exclusions, not just totals.
- Reuse rules-engine types, selectors and testing fixtures. Keep UI components setting-agnostic: prefer extending generic schema/rules-engine primitives and expressing faction- or setting-specific rules in `src/rules/*.json` over special-casing specific factions or settings in components. For picker or persistence changes, exercise bundled selections through save and restore, checking resolved choices and XP. Support current saves and drafts only; no legacy migrations or compatibility tests.
- Run focused tests with `npm run ng -- test --watch=false --include=<spec-path>`. Regenerate affected schemas with `npm run rules:schema`, never by hand. Run `npm run rules:verify` for read-only schema comparison, tool and spec type checks, all tests and a production build. When a fix also touches `../atow-transcripts`, run `npm --prefix ../atow-transcripts/tools run check-navigation` as well. Commit completed batches cleanly so `npm run rules:verify -- --changed` stays focused.
- Always update [RULES-AUDIT.md](../../../RULES-AUDIT.md), [RULES-AUDIT-INVENTORY.md](../../../RULES-AUDIT-INVENTORY.md) (when coverage/counts change), and [RULES-HANDOFF.md](../../../RULES-HANDOFF.md) (including `**Open audit inventory:**` and `## Completed`) for every audit task before finishing, keeping partial status where gaps remain. Check `src/rules/*.json` `Citation.Notes` (and `npm run check-audit` output) for follow-up markers (`"not yet modeled"`, `"remain unmodeled"`, `"not currently applied"`), clearing or updating stale notes when a rule is implemented. Run `npm run check-audit` to confirm zero errors, and report verification, unresolved evidence and the next recommended batch concisely.
