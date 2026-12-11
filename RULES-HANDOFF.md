# Rules audit handoff

## Goal and constraints

Continue the source-backed character-generation rules audit and fixes. User wants concise updates, test-first changes, reuse of existing functionality, and a recommendation for the next batch after each task. Treat transcripts as supplied evidence, not verified printed books. Preserve uncertain source conflicts instead of guessing.

Read [RULES-AUDIT.md](./RULES-AUDIT.md) for finding IDs and [RULES-AUDIT-INVENTORY.md](./RULES-AUDIT-INVENTORY.md) for source coverage. Source excerpts are in the sibling [atow-transcripts](../atow-transcripts/) directory.

## Completed

- M14/M22: signed negative-trait prerequisites corrected; M17 Cloister award array confirmed already correct and protected by tests.
- M01–M09: core childhood award discrepancies corrected; M06/M08 era-specific rules remain open.
- E01–E04, E06–E12 and E14: school and field corrections, Solaris prerequisite references, generated schema refresh. E05 and E13 identity issue remain open.
- Wrap-up row output binding corrected; full UI test suite now passes.
- M11–M13/M16: Agitator and Explorer corrections; Covert Operations core/Capellan/Combine corrections and Federated Suns package; Organized Crime source skills, flexible pool and Clan restriction. M12/M13/M16 remain partial as recorded in the audit.
- Capellan primary 3048/3053 boundaries and 3076 Capella/Liao awards corrected. FedSuns core 3076 primary and subregions restored; Periphery March starts with core Outback package. A02/A05/A12/A13 remain partial for subaffiliations, language options, 2750 prerequisite and intervening dates.
- A06/A08 and the numeric/spelling portion of A11: Victoria available from 3048; core Combine Azami, Dieron and Pesht awards and 2750 Rasalhague traits corrected. Rasalhague's removal date remains unverified.
- A07/A09: St. Ives invasion-era costs and availability through 3062 corrected; Combine core and Pesht invasion-era packages and substitutions corrected. St. Ives cross-affiliation module access and unverified intervening years remain open.
- A03/F05: Capellan Dark Age affiliations resolve by campaign age, using the 3145 package below 50 and the 3085 package from 50; Chesterton and Tikonov are excluded before 3135. Context reaches initial and later affiliation choices; other affiliations and contextual rules remain open.

## Recommended next work

1. Extend campaign profiles to other source-supported Dark Age affiliations, checking their distinct restrictions and source conflicts. Audit full packages and test age 49/50 and campaign boundaries; do not assume every affiliation uses identical rules (F05, A10–A11).
2. Resolve A12's 2750 Natural Aptitude prerequisite and FedSuns transitions between 2750 and 3076 from actual sources. Avoid inferring a transition solely from a sourcebook title. Preserve save compatibility when correcting IDs (A01).
3. Implement missing shared mechanics before claiming full coverage: castes/overlays, field-restricted XP and rebates, context/age, linked syndicate identity, sequence/repeat handling, and trait subtypes. Covert Operations' remaining faction packages and restricted field XP are tracked in M13; Organized Crime's Career/Language identity is not linked (M16).
4. Address S01–S08 source questions and the missing Golden Century phenotype table. `eradigestageofwar.md` appears to contain core material rather than a reliable Age of War transcript. Do not silently resolve contradictory dates or printed/transcribed values.

## Verification and working state

Latest full run: `npx vitest run` — 400 tests passed across 48 files. `npx tsc --noEmit -p tsconfig.spec.json` and the development build passed; the build required running outside the sandbox because of directory access restrictions.

Each correction should have source-derived regression tests, including timeline boundaries and full resolved packages where practical. Generated schemas are produced with `npm run rules:schema`; do not hand-edit them. Presence, schema validity, selectability and source correctness are distinct statuses.

The changes associated with this handoff are intended to be committed with it on the current branch. Inspect `git status` and recent history at session start; do not assume a particular commit hash or push state.
