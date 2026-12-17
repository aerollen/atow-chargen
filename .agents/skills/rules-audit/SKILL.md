---
name: rules-audit
description: Resume the ATOW rules handoff, investigate a finding, or correct character-generation data and behavior against source transcripts.
---

# ATOW rules audit

Work from the repository root. For review-only requests, report findings without editing.

## Establish the rule

- Check status and recent commits here and in ../atow-transcripts when resuming. Read the current scope and next work in [the handoff](../../../RULES-HANDOFF.md). Look up the requested IDs in [the audit](../../../RULES-AUDIT.md) and [source inventory](../../../RULES-AUDIT-INVENTORY.md). Check completed notes and current tests before reopening historical findings.
- Locate the relevant passage and exceptions in the sibling transcripts. Prefer a direct heading link to the owning passage. Before and after major transcript edits, follow the [source review](../../../../atow-transcripts/AGENTS.md#source-review-for-major-rules-edits): run `source-usages` for affected names, update active audit, inventory, handoff and wiki citations, then run `check-navigation` in the transcript tools. A valid overview link may no longer contain the cited rule. Treat transcripts as supplied evidence, not verified print. Preserve conflicts and manual checks rather than inventing classifications or dates. If reliable evidence confirms a transcription error, correct the saved Markdown as well as affected application data.
- Distinguish presence, schema validity, actual selectability and source correctness. For example, injecting a faction tag proves a conditional award, not that a player can select that origin.

## Correct and verify

Run `npm run rules:inventory` when changing bundled data or audit counts. Check drift against the current inventory table, not historical notes. Uncited books may represent planned coverage.

- Write a failing regression from the source before changing behavior. Exercise the relevant year or age immediately before, at and after a cutoff; distinguish campaign, birth and stage dates. Assert actual awards and exclusions, not just totals.
- Reuse rules-engine types, selectors and testing fixtures. For picker or persistence changes, exercise bundled selections through save and restore, checking resolved choices and XP. Support current saves and drafts only; no legacy migrations or compatibility tests.
- Run focused tests with `npm run ng -- test --watch=false --include=<spec-path>`. Regenerate affected schemas with `npm run rules:schema`, never by hand. Run `npm run rules:verify` for read-only schema comparison, tool and spec type checks, all tests and a production build.
- Update affected findings, coverage and handoff notes for completed work. Preserve partial status where gaps remain. Report verification, unresolved evidence and the next recommended batch concisely.
