# Rules audit handoff

## Goal and constraints

Continue the source-backed character-generation rules audit and fixes. User wants concise updates, test-first changes, reuse of existing functionality and types, simple shared designs, and a recommendation for the next batch after each task. Treat transcripts as supplied evidence, not verified printed books. Preserve uncertain source conflicts instead of guessing. Whenever a transcription error is confirmed against a reliable source, correct the saved rules Markdown as well as any application data.

Read [RULES-AUDIT.md](./RULES-AUDIT.md) for finding IDs and [RULES-AUDIT-INVENTORY.md](./RULES-AUDIT-INVENTORY.md) for source coverage. Source excerpts are in the sibling [atow-transcripts](../atow-transcripts/) directory.

## Completed

- To Serve and Protect is covered by a full character save/restore regression using a choice-bearing Police Officer Field, valid and invalid picks, and unresolved Field provenance. The supplied rule requires a Police Officer, Police Tactical Officer, or Detective Field and provides no fallback. The test fixture shortens the module duration only to fit the campaign window; source awards and Field definitions remain unchanged.

- To Serve and Protect now checks its four distinct +25-XP picks against held Police Officer, Police Tactical Officer and Detective Field skills. If a qualifying Field's provenance is missing, the app flags manual review while still enforcing four distinct picks. The supplied rule specifies no fallback; saved picks retain their existing format and are tested on restore.

- Character save/restore regression now covers Solaris Insider's no-Internship fallback and Internship Field choices, a repeated Insider's −100 XP In For Life, and unresolved Internship provenance. The fixture adds Solaris residence and shortens Insider duration solely to fit both paths into the campaign window; award and Field rules remain bundled.

- Solaris Insider now validates six distinct +25-XP picks against actual Solaris Internship Field skills, or against the Communications, Manager and Politician Field definitions when no Internship was taken. Missing Internship or fallback provenance is flagged for manual review. Repeats add −100 XP In For Life; the saved-pick format is unchanged and restoration is tested.

- Full bundled character round-trip now covers Solaris VII Games and a repeat, preserving the six Military Field picks and the repeat's −150 XP In For Life. It also checks rejection when a pick is supplied only by Officer Training and manual deferral for unresolved Tech Field provenance.

- Solaris VII Games now checks six distinct bonus skills against known acquired Military Fields, excluding Officer Training, when all held Field categories and provenance are known. Where a held Field could be an unclassified Tech Field or lacks provenance, the app retains the picks and explicitly defers membership to manual review. The supplied Markdown has no comprehensive Tech Field category, so no inferred Tech classification was added. Existing saved pick structure is unchanged.

- Solaris VII Games now recognizes the core-listed MechWarrior, Cavalry and Battle Armor training Fields for its prerequisite and applies the source's −150 XP In For Life on repeat. The six +45-XP picks still require manual Tech/Military Field checking; the supplied core Field list does not define a separate Tech category. The UI states the limitation.

- Tour of Duty mixed-Field audit: civilian Field skills are excluded from the known Military Field list; missing Military Field provenance remains manual. Fixed unresolved provenance so it no longer bypasses the selected-count and distinct-skill checks. Existing count/legacy round-trip coverage remains in place.

- Full bundled character round-trip now covers Tour of Duty after choice-bearing Sibko Cavalry, two valid awards, invalid selection after reload, and a legacy save without the award count (which retains its two choices but defaults to ten and remains incomplete).

- Tour of Duty now supports choosing zero through the source maximum of six/seven/ten +25-XP skill awards. When all held Military Field provenance is known, each selected skill must be distinct and present in those Fields; unknown Field provenance is explicitly left for manual validation. The count is saved optionally, with older saves defaulting to their former maximum. Tests cover valid/invalid picks, count changes, zero, legacy saves and restoration.

- Tour of Duty audit: core p.80 specifies skills the character possesses from Military Fields, not simply generic military skills; corrected all three core Markdown summaries. Core-listed Military and Clan Military Field IDs now imply the Tour of Duty prerequisite, replacing an ungrantable planned tag. The bonus-skill picker still forces the maximum number of unrestricted picks; the UI explicitly identifies both limitations.

- Think Tank flexible XP now excludes attributes: the local core printing p.80 limits it to non-military, non-combat Traits and Skills. Corrected the core Markdown's broader category label; the Trait/Skill classification remains a manual check because no comprehensive classification was found.

- Full bundled-rules character regression now completes Freeborn Sibko/Cavalry and Civilian Job, round-trips the saved character, verifies concrete Field choices and valid awards, and rejects an invalid pick after reload.

- Bundled Clan Cavalry Field regression now selects and restores all three real choice-bearing rows and checks valid and invalid Civilian Job picks. This exercises the actual shared rules data, but still is not the complete character save/restore path.

- Added a character-level regression for carrying a prior module's Field to Civilian Job, checking valid versus invalid picks and excluding later Fields. It uses mocked Field provenance and does not replace the still-needed full bundled-rules saved-character round trip.

- Added an integration regression that restores a choice-bearing module Field, reconstructs its concrete skill provenance, and checks valid versus invalid Civilian Job picks. This uses a synthetic Field and component fixtures, not a full saved-character Sibko-to-Civilian-Job round trip; that end-to-end regression remains open.

- Module Field provenance audit: every currently bundled module/option Field tag has a corresponding explicit FieldAward and no conditional experience rows in that same timeline event. A regression check flags new tag-only or conditional cases; no speculative Field skills were added. Conditional or externally supplied provenance remains unsupported.

- Civilian Job Field provenance now includes explicit module and module-option FieldAwards as well as Stage 3 Fields. Source-row award grouping retains concrete choices after save restoration and excludes unrelated module awards. Conditional or otherwise ungroupable Field sources remain a manual check; Career relevance is still unresolved.

- Civilian Job's four +20-XP picks are now checked as four distinct concrete skills from one acquired Stage 3 Field when all held Field identities are represented by Stage 3; the chosen field is implicit in the picks, preserving the save format. Relevance of that Field to the Career remains manual because the source does not define a mapping. If any held Field came from an ungrouped non-school source, the app skips automatic field matching to avoid rejecting valid choices and tells the player to check manually.

- Civilian Job fallback: core p.74 says the extra 80 XP is flexible if the character has no Field (not merely no matching Career Field); corrected the supplied core transcript against the local printing. Implemented the no-Field fallback while preserving the ordinary 85-XP share position. Older no-Field saves with four picks are explicitly reported for reallocation. Characters with Fields still need their Career Field membership checked manually.

- Civilian Job audit: restored the second source-specified +50 XP Interest choice, appended after existing parameter choices to preserve their saved order. The supplied core and Age of War Markdown do not define how a Career subskill identifies its Career Field, so field selection and the no-field fallback remain unimplemented; arbitrary four-skill picks are still a placeholder. Also fixed experience binding to preserve Preparatory School aggregate caps.

- F04 audit: Think Tank's non-military/non-combat allocation restriction lacks a supplied classification of every Trait and Skill. Civilian Job's four +20-XP picks require a single chosen Career Field, or an 80-XP flexible fallback when no Career Field exists; its current arbitrary four picks remain incorrect. Both modules now visibly identify their manual restrictions; no invented classifications or automatic enforcement were added.

- Preparatory School flexible XP now enforces the source's 80-XP aggregate trait cap across all selected traits, in addition to per-option caps. Data-defined group limits reuse the existing allocation and save format; over-limit saved choices remain editable and incomplete. Tests cover cross-trait sums, allocation correction, restoration and source data.

- Postgraduate Studies: the 175-XP flexible pool requires at least 100 XP across at most four distinct skill instances selected in Stage 3 University fields. Concrete field selections are passed to Stage 4 and restored from the existing saved fields. The remaining 75 XP can go anywhere; old allocations are preserved but invalid ones must be corrected.

- Ghost Bear aerospace-pilot aptitude audit: Golden Century, FM:3085 and 3145 require a single Fighter Pilot field skill in place of the MechWarrior field aptitude for aerospace pilots; core wording differs. The app has no pilot designation or verified Fighter Pilot skill list (S10), so the substitution is not implemented and normal aptitude can be incorrect for pilots. Ordinary Ghost Bear MechWarrior aptitude is regression-tested; do not apply the pilot exception to all Ghost Bears.

- Historical Snow Raven Aerospace-Naval now requires the Aerospace phenotype. This 3048–3062 restriction is inferred from the supplied Golden Century and FM:3085 rules; those Era Report packages do not explicitly establish it. Tests cover matching, nonmatching, absent and unresolved phenotype state.

- Historical specialist castes: added advanced Elemental for Ghost Bear and Hell's Horses and Aerospace Naval for Snow Raven, with complete award and availability tests. Historical Clan restrictions are conservative inferences from the 3145 rules and core advanced training; Nova Cat remains excluded. Schema generation and TypeScript checks passed, as did all 497 tests.

- Smoke Jaguar: added the distinct 3048–3052 and 3053–3060 Invading Clan packages with historical warrior/civilian castes, shared Clan identity and full-award/boundary tests. Preserved the source's Distrust versus Hate Nova Cats wording and 3061 removal.

- Nova Cat: added distinct 3048–3052 and 3053–3060 Invading Clan packages and the Era Report 3062 Markdown's explicit return to core rules in 3061–3062. Historical caste exclusions and the Dark Age campaign restriction remain enforced; 3063–3075 stays unmodeled. Complete packages and boundary tests pass.

- Ghost Bear 3048–3052: added the distinct Era Report 3052 p.160 Invading Clan package with shared historical castes and the existing Clan identity tag. Full awards and boundaries are tested; the late-invasion and core packages and unmodeled transition gap are unchanged.

- Diamond Shark, Jade Falcon and Wolf: added their core-referenced 3048–3062 Invading Clan packages and historical warrior/civilian castes from the supplied Era Report Markdown files. Full package equality and boundaries are tested; Wolf-in-Exile and the 3063–3075 transition remain unmodeled.

- Homeworld Hell's Horses: added the shared 3048–3062 package from both Era Report Markdown files with historical castes and the existing Clan identity. Its source-prescribed +100 XP for Hate Invading Clans cancels the parent affiliation's -100 XP; the combined ledger result is tested. The 3063–3075 gap is unmodeled.

- Snow Raven: added the two distinct Homeworld Clan packages for 3048–3052 and 3053–3062 from the supplied Era Report Markdown, with historical castes and the same Clan identity tag as the Invading Clan option. Raven Pride is interpreted as Compulsion following the core Markdown; full-award and era-boundary tests pass. 3063–3075 remains unmodeled.

- Star Adder 3048–3052: added the distinct Era Report 3052 p.160 Homeworld Clan package and shared historical castes. Full-award and boundary tests preserve the distinct 3053–3062 and 3076 packages and the unmodeled 3063–3075 gap.

- Coyote, Fire Mandrill and Goliath Scorpion: added their core-referenced 3048–3062 Homeworld Clan packages with historical warrior and civilian castes, matching the supplied Era Report Markdown files. Full package equality, languages, caste availability and era boundaries are tested; 3063–3075 remains unmodeled.

- Cloud Cobra 3048–3062: both Era Report Markdown files reference the core package. Added the historical package with warrior and civilian castes, retaining the unmodeled 3063–3075 gap and provisional later carry-forward; package equality and year boundaries are tested.

- Burrock 3048–3059: extended the existing package to 3048 using matching Era Report 3052 Markdown and local PDF p.160, with separate era citations and full-award/boundary/caste tests. The earlier source says absorption in 3059; the later source explicitly allows selection through 3059. Earlier years remain unmodeled.

- Blood Spirit 3048–3052: added the distinct Era Report 3052 p.160 Homeworld Clan package with shared castes, preserving the 3053–3062 version and unmodeled 3063–3075 gap. Full-award and boundary tests cover 3047, 3048, 3052, 3053, 3062, 3063 and 3076.

- Blood Spirit 3053–3062: checked the complete Markdown package against the local Era Report 3062 PDF p.154. The omitted Small Arms +15 is now in both Markdown and application; the remaining awards match. Full-package and boundary tests pass.

- Ice Hellion now uses the core package under Homeworld Clan in 3048–3062 with shared warrior and civilian castes. Steel Viper uses distinct early and late invasion packages under Invading Clan in 3048–3052 and 3053–3062. The supplied Era Report Markdown and local PDFs pp.160/154 agree; 3063–3075 remains unmodeled for both, not a historical exclusion. Both parent Clan affiliations are now available from 3048.

- Core Star Adder and Steel Viper packages and transcript corrected against the supplied core PDF page 60. Star Adder's selected compulsion is -60 XP; Steel Viper gains its missing Connections and Survival/Any. Existing Steel Viper saves need a Survival selection. Full core packages and boundaries are tested; historical packages are unchanged.

- Ice Hellion: visually verified the supplied core PDF page 60 (PDF page 22; SHA-256 `4678b419a088a4a694be08f6634587e346ebb106d789b7929a4b92db47993e45`) and corrected both the transcript and core package. WIL is +50, Interest/Clan Remembrance +15, Martial Arts +10 and Negotiation +15; Melee Weapons is not listed. The PDF's printing is not identifiable from this partial file. Full-package regression and prior availability boundaries pass.

- Cloud Cobra's Theology choice uses a `Theology/…` template and its other-skill choice excludes Interest and Protocol as categories. This is a conservative interpretation of “other Skill”; distinct subskills may warrant source clarification. Invalid legacy selections are reported on restore. Fire Mandrill's two attribute picks already exclude Willpower; whether they must differ from each other is unclear, so no additional restriction was imposed.

- Natural Aptitude supports subskill selection for unrestricted skill choices, Coyote Technician and Goliath Scorpion Gunnery/Interest; active matching skills show the 3D6 keep-best-two rule. Wrap-up can purchase a new aptitude using the skill's valid TP price and INT limit. Legacy choices missing a subtype are reported for completion and are not applied indiscriminately.

- Subaffiliation secondary languages now join birth language options, with data-defined caste prerequisites and deduplication. Fire Mandrill's six languages and Goliath Scorpion's Russian and warrior-only Battle Language are modeled. Selected options survive reordering and invalid choices are cleared; save/restore and eligibility are tested. Warrior castes remain unavailable for the 3076 core Goliath Scorpion snapshot.

- F01 partial: added the core 3076 Fire Mandrill package and civilian castes. The language award uses the six source languages; the scope of the two other-attribute picks remains ambiguous. Later carry-forward is provisional.

- F01 partial: added the core 3076 Goliath Scorpion package and shared civilian castes. Later carry-forward is provisional.

- F01 partial: added the 3076 core Coyote package and shared civilian castes. Later carry-forward is provisional.

- F01 partial: added the 3076 core Cloud Cobra package and shared civilian castes; later carry-forward is provisional.

- F01 partial: added the 3076 core Ice Hellion subaffiliation, its complete listed XP package and shared civilian castes. Earlier years are unmodeled and later carry-forward is provisional; neither is a historical availability claim.

- Clan Warrior Washout now requires Freeborn or Trueborn Sibko as the immediately preceding stage. Module availability and saved-stage restoration enforce the same data-defined predecessor rule; intervening schools or modules do not qualify.

- E18 partial: Stage 3 returns a data-defined 6 XP per purchased field skill to the wrap-up pool. New Sibko selections likewise return their branch-specific rebates to the pool; older saves retain their existing flexible allocations without a second rebate.
- Freeborn Sibko Cavalry: corrected the transcript's Clan Cavalry table to include Artillery, as in the printed core field table. Added its 50 XP and 10 XP rebate. New selections receive the rebate in the XP pool; legacy saves retain their prior flexible allocation.
- Sibko partial: added the missing core Clan field definitions and field identity tags to Freeborn and Trueborn branches, including advanced variants. Sibko field awards expand from the shared 3076 core definitions, preserving award and saved-choice order. Module stages include field prerequisites available in the module year, with the source-defined Freeborn phenotype exception. Implant subtype is not modeled. Earlier field timelines are not asserted. Infantry's ordinary Basic Training requirement versus Clan Basic Training needs source clarification.
- Infantry prerequisite review: the core Infantry field names Basic Training, while Freeborn Sibko grants Clan Basic Training and directs readers to the Infantry field prerequisite. No checked source explicitly equates them. The generator treats them as separate field identities; a regression test records that behavior, not an authoritative ruling.
- Sibko sequence: Freeborn and Trueborn require an immediately following Stage 4; wrap-up is blocked even if no Stage 4 fits, and incompatible saved sequences are reported. The [2014 online core printing](https://www.yumpu.com/en/document/view/26414291/battletech-rpg-a-time-of-war/70) says Clan warriors proceed to Stage 4: Real Life; the transcript's narrower Clan-affiliated-module wording has been corrected against that printing. No extra module restriction is imposed on that basis; a later-printing difference has not been ruled out.

- F01 partial: Ghost Bear has distinct ER:3052 and ER:3062 packages with shared castes. The 3063–3075 gap is unmodeled, not a claim of historical unavailability; after 3080 the core option redirects conceptually to the still-unimplemented Dominion affiliation.

- F01 partial: Star Adder now has the distinct ER:3062 3053–3062 package with shared warrior/civilian castes; 3063–3075 remains intentionally unmodeled, not historically unavailable. The full package and boundaries are regression-tested.

- F01 partial: Burrock's shared invasion-era package and castes are selectable in 3048–3059; 3060 is excluded per the later source. Earlier years remain unmodeled, not historically unavailable. S10 remains unresolved.

- F07 partial: phenotype timelines expose source-named bonus traits and aptitude labels. The source calls Aerospace's aptitude “Clan Fighter Pilot” while its field table calls the corresponding-looking field “Clan Aerospace Warrior”; do not assume equivalence without verifying. Field integration remains open.
- F07 further partial: canonical `resolveExperience` includes fixed-level phenotype traits before opposed-trait resolution, with their XP excluded from the ledger total. Standard bonus data starts at 2951, explicitly supported by Golden Century; earlier Clan bonus rules remain unresolved rather than inheriting core grants. Aerospace cancellation and wrap-up buy-off/undo are covered; stage stat prerequisites are deferred to the resolved character ledger, and a regression test protects a stage requirement satisfied by a free phenotype trait during wrap-up. Other edge cases remain. Elemental and MechWarrior aptitude matching uses source-defined fields and displays TN −1 on matching skills; Aerospace remains unresolved under S10. The fields are currently available from the 3076 core snapshot only, and unresolved field choices stay unknown rather than matching all alternatives.
- F01 further partial: core Invading Clan packages now include Diamond Shark, Ghost Bear, Hell's Horses, Jade Falcon, Nova Cat, Snow Raven and Wolf; Homeworld packages include Blood Spirit, Star Adder and Steel Viper. These use a shared four-civilian-caste overlay set also reused by Nova Cat District. Core says warrior castes are unavailable after 3075, but the later 3145 source contains warrior/sub-caste options: later affiliation-era integration remains open. The core package carry-forward is provisional, not a verified era transition. Nova Cat's core option carries the Dark Age campaign restriction requiring Combine affiliation.
- F01 historical Blood Spirit: 3053–3062 uses the distinct ER:3062 package and shared warrior/civilian castes. 3063–3075 is intentionally unmodeled, not a claim the Clan disappeared. A 3060 Blood Spirit Aerospace origin reaches the historical advanced ProtoMech option regardless of campaign year.
- F01 Dark Age: Inner Sphere Clan profiles now use 3145 below age 35 and FM:3085 at 35+. Hell's Horses has the 3081 hatred replacement, complete 3145 XP package and restricted advanced Elemental caste; Sea Fox and Wolf have their 3145 XP packages. A data-defined restricted choice on an open parameter supports Wolf's German/Swedish pick as one pick. The extra 25 XP for Republic-enclave warriors, rank-dependent Sea Fox restrictions, and successor affiliations remain open. Ghost Bear/Snow Raven leave this parent after 3080; younger 3145 Jade Falcon is intentionally unmodeled because `Attrition/RFL` is not identifiable, not historically absent. Preserve the Sea Fox Aerospace-Naval conflict S11.
- S12: the publisher's [A Time of War errata v4.0](https://battletech.com/wp-content/uploads/sites/6/2025/06/92_A-Time-of-War-2024-11-17-v4.0.pdf) corrects Tech Empathy/Gremlins to affect Technician XP after character creation. Their creation-time modifiers are removed; Fast/Slow Learner and Illiterate remain active. Post-creation advancement is not implemented. The errata does not resolve S10.
- Ghost Bear birth affiliation now excludes the Aerospace phenotype, consistent with the core, Golden Century and 3145 transcripts. The restriction applies to that phenotype, not to freeborn Sibko in general; future Ghost Bear successor affiliations must grant the same Clan identity tag.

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
- F01/F05: `era:dark-age` defines a reusable year range; tag requirements select `birth`, `module`, or `campaign` via `Year`. Existing `If`/`Then` prerequisites apply the 3101–3145 ProtoMech restrictions to the campaign year; an absent year leaves the condition unknown. TankWarrior remains unimplemented: aptitude replacement is missing, and the supplied 3106 birth-year and campaign-year wordings conflict.
- User rejected a separate `CampaignRestrictions` mechanism and then the campaign-specific era tag. The current design uses `Years` ranges on reusable `era:*` tags, evaluated by ordinary tag requirements with an explicit `Year` selector. Existing `Or` supports overlapping eras. Birth phenotype evaluation supplies the birth year; module contexts distinguish birth, module start and campaign start. Do not treat an unknown year as a non-match.
- Stages 1–4 now share a typed `campaignYear` input on `StageComponent`; Stage 3 receives the value directly rather than subscribing to a separate observable. Stage 0 does not extend that base and retains its own input.

## Recommended next work

S10 audit: the supplied core and Age of War Markdown name the aptitude Clan Fighter Pilot but list Clan Aerospace Warrior as the training field. Golden Century and Era Report 3145 mention Fighter Pilot Field Skills without defining the field. None establishes the mapping; regression coverage keeps its modifier unknown even for all five Aerospace Warrior skills. Obtain a verified later printing or publisher clarification before linking them.

S09 corrected: the Blood Spirit advanced-training restriction and Inner Sphere Clan ProtoMech use restrictions have distinct scopes; the latter no longer blocks Blood Spirit's advanced option. TankWarrior remains unresolved (birth after 3106 versus campaign after 3106).

1. **Next:** Audit the remaining Stage 4 Field-based awards in the supplied rules Markdown, including ComStar/Word of Blake Service and its no-Field fallback. Obtain a definitive Tech Field category before automating ambiguous Solaris VII Games cases. Resolve the Career-to-Field relationship before automating Civilian Job career relevance. For Ghost Bear aerospace pilots, first establish a pilot designation and verified Fighter Pilot field skill list (S10); do not apply their substitution to every Ghost Bear. Revisit TankWarrior only after resolving the conflicting 3106 birth-year/campaign-year wording; preserve S09 and S11. Obtain FM:3058 or an authoritative correction, a Nova Cat language list, and Rasalhague removal evidence (S06, A10–A11).

3. Resolve A12's 2750 Natural Aptitude prerequisite and FedSuns transitions between 2750 and 3076 from actual sources. Avoid inferring a transition solely from a sourcebook title. Preserve save compatibility when correcting IDs (A01).
4. Implement missing shared mechanics before claiming full coverage: field-restricted XP and rebates, linked syndicate identity, remaining sequence/repeat handling, and trait subtypes. Covert Operations' remaining faction packages and restricted field XP are tracked in M13; Organized Crime's Career/Language identity is not linked (M16). Address S01–S08 and the missing Golden Century phenotype table; `eradigestageofwar.md` appears to contain core material rather than a reliable Age of War transcript.

## Verification and working state

Latest full run: `npx vitest run` — 468 tests passed across 51 files; `npx tsc --noEmit -p tsconfig.spec.json` passed. A subsequent focused run passed 50 tests. The production build passed outside the sandbox before the latest field/sequence changes; Angular cannot resolve project paths inside the sandbox. The initial bundle budget error limit was raised from 1 MB to 1.25 MB; the 500 kB warning remains. This was a budget change, not a bundle reduction.

Each correction should have source-derived regression tests, including timeline boundaries and full resolved packages where practical. Generated schemas are produced with `npm run rules:schema`; do not hand-edit them. Presence, schema validity, selectability and source correctness are distinct statuses.

At handoff, HEAD is `4a0f04f` (`commit of progress sofar`) on `agents/atimeofwar-md-file-c-3a-users-aerol-documents`, tracking its origin branch. The chargen checkout has extensive uncommitted application, rule, schema, test, budget and audit changes, including untracked `src/app/rules-engine/sibko-fields.spec.ts`. The sibling transcripts checkout has uncommitted changes to `atimeofwar.md`, including pre-existing edits and the confirmed corrections above. Preserve all changes. The branch reports no ahead/behind status against its locally recorded upstream; remote freshness has not been checked. Inspect `git status` in both repositories and recent history before resuming.
