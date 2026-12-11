# Rules audit handoff

## Goal and constraints

Continue the source-backed character-generation rules audit and fixes. User wants concise updates, test-first changes, reuse of existing functionality and types, simple shared designs, and a recommendation for the next batch after each task. Treat transcripts as supplied evidence, not verified printed books. Preserve uncertain source conflicts instead of guessing.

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
- F05: Federated Suns age profiles use 3145 below 50 and 3085 at 50+; the obsolete 3145 primary prerequisite is removed. Younger Combine profiles use 3145, with Dieron and Nova Cat campaign dates. Older Combine selection remains unresolved due to the source citation conflict; Nova Cat language/caste and Rasalhague removal are not complete.
- A10/Nova Cat: removed unsupported 3145 Swedish and the literal “Any Nova Cat Language”; a free-entry language choice is available but does not enforce the Nova Cat-only restriction. Added missing Interest/Clan Nova Cat +35 and corrected its citation.
- F01: added a separate, data-defined affiliation overlay selector with XP, tags, and backwards-compatible save/load. Nova Cat has its eight source-listed castes plus Mystic, tagged `rule:gm-permission`. This tag marks a GM-dependent choice but does not verify or enforce approval. The supplied Mystic modifiers are additional; the underlying caste definition is not supplied. Other Clan affiliations, caste prerequisites, phenotype restrictions, and sub-castes remain open.
- F01: caste identities now imply warrior, scientist/technician, and warrior/merchant categories; source-backed caste-only module requirements use those instead of fake field tags. Freeborn Sibko phenotype exemption and Nova Cat advanced/naval caste exclusions are covered by tests. Do not add blanket phenotype restrictions to freeborn characters.
- F01/F05: `era:dark-age` defines a reusable year range; tag requirements select `birth`, `module`, or `campaign` via `Year`. Existing `If`/`Then` prerequisites apply the 3101–3145 ProtoMech restrictions to the campaign year; an absent year leaves the condition unknown. TankWarrior remains unimplemented: Hell's Horses affiliation and field aptitude replacement are missing, and the supplied 3106 birth-year and campaign-year wordings conflict.
- User rejected a separate `CampaignRestrictions` mechanism and then the campaign-specific era tag. The current design uses `Years` ranges on reusable `era:*` tags, evaluated by ordinary tag requirements with an explicit `Year` selector. Existing `Or` supports overlapping eras. Birth phenotype evaluation supplies the birth year; module contexts distinguish birth, module start and campaign start. Do not treat an unknown year as a non-match.
- Stages 1–4 now share a typed `campaignYear` input on `StageComponent`; Stage 3 receives the value directly rather than subscribing to a separate observable. Stage 0 does not extend that base and retains its own input.

## Recommended next work

1. Implement source-backed Clan affiliations and the shared phenotype Field Aptitude mechanism (F01/F07), then revisit TankWarrior after resolving the conflicting 3106 birth-year/campaign-year wording. Check the interaction of the historical Blood Spirit-only advanced ProtoMech option and the Dark Age Hell's Horses/Snow Raven restriction; together they currently permit no advanced option. Obtain FM:3058 or an authoritative correction, a Nova Cat language list, and Rasalhague removal evidence (S06, A10–A11).
2. Resolve A12's 2750 Natural Aptitude prerequisite and FedSuns transitions between 2750 and 3076 from actual sources. Avoid inferring a transition solely from a sourcebook title. Preserve save compatibility when correcting IDs (A01).
3. Implement missing shared mechanics before claiming full coverage: castes/overlays, field-restricted XP and rebates, context/age, linked syndicate identity, sequence/repeat handling, and trait subtypes. Covert Operations' remaining faction packages and restricted field XP are tracked in M13; Organized Crime's Career/Language identity is not linked (M16).
4. Address S01–S08 source questions and the missing Golden Century phenotype table. `eradigestageofwar.md` appears to contain core material rather than a reliable Age of War transcript. Do not silently resolve contradictory dates or printed/transcribed values.

## Verification and working state

Latest full run: `npx vitest run` — 418 tests passed across 50 files; `npx tsc --noEmit -p tsconfig.spec.json` and the development build passed.

Each correction should have source-derived regression tests, including timeline boundaries and full resolved packages where practical. Generated schemas are produced with `npm run rules:schema`; do not hand-edit them. Presence, schema validity, selectability and source correctness are distinct statuses.

Recent work includes `93190b4` (Dark Age affiliation rules), `e20f175` (caste overlays and GM-permission tag), and `738908e` (caste prerequisites), followed by era requirements, ProtoMech restrictions, shared stage input, tests, and regenerated schemas. Do not assume changes have been pushed; inspect `git status` and recent history when resuming.
