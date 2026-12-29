# Rules audit handoff

## Goal and constraints

**Save scope:** Support current-format saves and drafts only. Prior data is disposable; do not add migrations, compatibility shims or legacy tests. Older completion notes describe past work, not compatibility requirements.

Continue the source-backed character-generation rules audit and fixes. User wants concise updates, test-first changes, reuse of existing functionality and types, simple shared designs, and a recommendation for the next batch after each task. Treat transcripts as supplied evidence, not verified printed books. Preserve uncertain source conflicts instead of guessing. Whenever a transcription error is confirmed against a reliable source, correct the saved rules Markdown as well as any application data.

Read [RULES-AUDIT.md](./RULES-AUDIT.md) for finding IDs and [RULES-AUDIT-INVENTORY.md](./RULES-AUDIT-INVENTORY.md) for source coverage. Source excerpts are in [atow-transcripts/rules](../atow-transcripts/rules/). Follow the core, 3085 and 3145 indexes to topic files. Earlier line references describe historical snapshots.

## Completed

- F06/F07: [Early Clan Eugenics](../atow-transcripts/rules/eradigestgoldencentury.md#early-clan-eugenics) uses birth, not campaign year. Before 2860 non-Normal Clan phenotypes get human bounds and Reputation +100/CHA −50 XP. The 2860–2900 table includes bonuses without aptitudes. Standard benefits return in 2901 with CHA −1/max 7 through 2950. Undated previews use the latest definition. The existing 2819 onset reflects program start, not proof of first births. Historical Field lists remain open; see N03 for the Ghost Bear pilot substitution.

- N01/F10: [Deep Periphery](../atow-transcripts/rules/atimeofwar/affiliations.md#deep-periphery) (core p. 58) covers four origins for campaign 3076. Corrected Castilian DEX and Protocol to +25 each and Umayyad Combat Paralysis to Reputation −10. Castilian Rank cannot exceed Title. Umayyad warrior checks use Warrior class or Military Fields; Officer/MechWarrior require positive Title. JàrnFòlk may take only Family Training in Stage 3, without MechWarrior or Battle Armor Fields until leaving. No separate Undergraduate Studies module or equipment-use check. Hanseatic serfdom uses a negative Wealth award and final Wealth ≤0 TP, not untouched zero. Birth penalties use final resolved traits; later affiliation changes and temporary losses need manual review. All four origins round-trip without the Minor Periphery modifier.

- N01/F10: [Minor Periphery](../atow-transcripts/rules/atimeofwar/affiliations.md#minor-periphery) (core p. 57) covers five origins in the 3076 campaign. Corrected Equipped to −150, secondary language to Any, Franklin MedTech and Protocol/Novo Franklin, and school and trait restrictions. Exclude both Stage 2 schools, University, Military Academy and Postgraduate Studies. Franklin noncitizens may train only in Basic Training, Infantry and Cavalry among military options. Mica/Rim bar Nobility and local Titles, not Citizenship. The unscoped Title is treated as local; foreign Titles need manual review (F08). All five origins restore with the [Companion −1 modifier](../atow-transcripts/rules/atimeofwar/character-creation.md#random-life-events-table).

- N01/M13: [Major Periphery State](../atow-transcripts/rules/atimeofwar/affiliations.md#major-periphery-state) (core p. 58, PDF page 20) covers the 3076 campaign snapshot only. All five origins trigger Periphery Covert awards after restoring Police Academy and Police Officer. Corrected Marian Strategy to +5 and the ban to all Stage 3 modules. Treat Citizen as Citizenship (+2 TP); require it for non-Slave childhood, Military School, Preparatory School and all Stage 3 via ordinary stat prerequisites. Other eras remain separate.

- A05/N01/F13: Verified core pp. 54–56 and 142. Lyran Alliance and five provinces are selectable in the 3076 snapshot, including Covert routing. Liao uses the eight-language FedSuns/Lyran union for its core package. All 57 Master Skills rows match the catalog; base TN now derives from complexity. Scrounge remains unsourced. F13 now applies provisional Age of War dates at Stage 3 entry (see Era Rules & Historical Transitions).

- M20/F02: To Serve and Protect filters to held Police Officer, Police Tactical Officer and Detective skills. Service pools held skills on both option and standalone paths; no Field allows any four distinct skills. Solaris VII Games excludes Officer Training and filters known Military skills, including repeats. Missing records or uncertain Tech membership leave manual choices. Changed Fields clear stale picks; existing saves retain their format.

- M20/F02/F04: Tour pools held Military skills; Covert also includes Intelligence/Police. Civilian Job requires four picks from a single Field; earlier picks narrow later lists. Concrete subskills remain distinct. Changes clear incompatible picks, restore reports unavailable choices and saves retain separate parameter values. Incomplete records retain manual membership review, counts and distinctness.

- M13/F08/E17: In 3076 the bundled Capellan, Combine, FedSuns, FRR, FWL, Lyran and order origins trigger Covert packages. Major Periphery now routes too; Terran access is covered in the 2750 snapshot below. The Great Houses and FRR still have routing-only coverage here. Independent remains a replacement.
- [Core transcript](../atow-transcripts/rules/atimeofwar.md) lines 2324/2331, 2902, 3226, 3373 and 3549–3557: both Trueborn ProtoMech branches and pilot training award EI Neural Implant. The Field and training check that subtype. Covert Implant/Prosthetic (+50) restores from the old generic option key; Lost Limb (−50) and standalone Guerilla Prosthetic remain distinct. Generic implants do not count as EI.

- S02: Companion p. 77 confirms existing half/third allocation rules. Corrected transcript footnotes and roll 8 label; F10 results and modifier corrections are recorded below.
- S01: reopened and corrected the page citations and Stage 3 omissions (transcript line 123); verified printed *Era Digest: Age of War* pp. 19–20, 22. Replaced the mislabeled *AToW* core duplicate in `eradigestageofwar.md` with the actual Age of War rules (`2400–2570`): Baseline Human only, Affiliation Restrictions, Principality of Rasalhague, Major Periphery State (including `Rim Worlds Republic`), Stage 1–4 Life Module restrictions (preserving the printed `"page XX"` BattleMech-timeline placeholder), economic adjustments (noting the printed `"GOLDEN CENTURY"` header typo on Price Multipliers), and the Age of War RAT. Application integration remains open (`N02`, `F01`, `F05`, `F13`); the deleted file's garbled `Lyran Alliance` excerpt was not from Age of War, and core Lyran was subsequently verified on printed p. 56.

- S07: verified the Golden Century rules and affiliation pages against printed *Era Digest: Golden Century* pages. Updated `eradigestgoldencentury.md` with the missing `Golden Century Phenotypes (2860 through 2900)` table (including bonus traits and no Field Aptitudes), resolved the `2900` overlap (`2860–2900` vs. `after 2900 through 2950`), split Fire Mandrill's `Natural Aptitude/Any` and `Sixth Sense` trait options, fixed Goliath Scorpion (`Battle Language`, `Necrosia`), Sea Fox wording, and the Freeborn `Normal Human` fallback note, and confirmed Hell's Horses prints `"Ghost Bear hatred of Clan Hell's Horses begins after 2921..."` verbatim alongside `Compulsion/Hate Ghost Bears (−200 XP)*` as an upstream copy-paste error. Application data/engine integration remains tracked under F06/F07/N03.

- The 3145 Capellan parent, Sian, Sarna, St. Ives, Chesterton and Victoria now expose an open language choice because the referenced 3145 Federated Suns profile allows any secondary language. Sian's 3145 INT +75 and explicit Canopian options are corrected; earlier profiles are unchanged. Chesterton's incorrect Protocol/Capellan is corrected to FedSuns, and old selections of the removed option are reported on restore. Existing language option keys remain valid.

- Language/Affiliation module awards now use the current affiliation's primary and eligible secondary language lists instead of cultural Protocol/Streetwise bindings. Choices are appended to preserve prior Or-choice indexes; legacy saves are prompted to select the previously automatic language. Removed literal TODO language awards, preserving unresolved options as flagged manual choices and reporting legacy TODO selections. Victoria 3145 now offers the source's Canopian languages; Sarna's 3145 language award is corrected to +10 XP. Era-specific FWL and Lyran language restrictions remain manual.

- Independent Covert Operations is an optional replacement for the normal affiliation awards, selectable for Inner Sphere/Periphery characters and persisted independently of old saves. Its distinct prior-stage tag prevents repeating this package without banning a later normal Covert module. Washout, Cloister Training, Postgraduate Studies and ProtoMech Pilot Training now use ordinary no-repeat tag prerequisites across their timelines. Full Independent awards, replacement, restoration and no-repeat checks are covered.

- Covert Operations' Free Worlds League package is encoded for both timeline states, including its two opposite-sign trait choices. `Or` experience options can override the common XP quantity, retain existing saved-choice keys, and reflect the selected XP in module subtotals. The core League origin is selectable for campaigns 3076–3079.

- Covert Operations adds complete conditional ComStar/Word of Blake/Terran, Free Rasalhague, Lyran and Periphery packages for both timeline states, with source-award tests. Free Rasalhague is selectable in the core 3076 snapshot. ComStar and Word of Blake are selectable orders; Terran Hegemony is limited to 2750; Major Periphery grants the Periphery location tag. Open or closed subskill choices use the existing parameter selector. Existing saved choice indices are preserved by appending entries.

- Covert Operations now allows zero through six distinct +25 XP awards from held Military or Intelligence/Police Fields, checking concrete skills when provenance is known. Its former unrestricted 150-XP allocation remains visible and saved for old characters, but must be explicitly converted to complete the module; new counts round-trip and old allocations are not silently discarded.

- Merchant options validate five or six distinct picks against the named Merchant, Merchant Marine, and (where specified) Manager Field definitions, without requiring those Fields to be held. Warrior-Merchant may instead use skills from held Clan Warrior Fields, without mixing the two alternatives. Missing Field definitions or uncertain Warrior Field classification/provenance defer the affected alternative to manual review. Pick save format is unchanged. The source does not explicitly say the named commercial Fields must be held, unlike its Warrior alternative.

- Clan Warrior Washout and Cloister Training validate their two and three distinct Field picks respectively. Washout's two must match one known Clan Warrior Field; Cloister's three may span known Clan Warrior Fields. Unclassified Fields (including Clan Basic Training and Infantry) or missing provenance defer membership to manual review; this commonly applies to Sibko characters. Count and distinctness remain enforced. Existing saves retain their pick format.

- Post-3101 ComStar Service now combines the core fixed awards with the Word of Blake branch, replacing its two hatred Compulsions with −175 XP In For Life. The existing 3102 start remains because the supplied Dark Age and 3145 sources disagree on 3101; complete package and boundary tests cover the chosen representation.

- ComStar/Word of Blake Service validates four distinct +40-XP picks against held Fields when provenance is complete; without a Field any four distinct skills are allowed. Missing provenance is flagged for manual review. Both option and standalone paths retain the existing saved picks.

- To Serve and Protect is covered by a full character save/restore regression using a choice-bearing Police Officer Field, valid and invalid picks, and unresolved Field provenance. The supplied rule requires a Police Officer, Police Tactical Officer, or Detective Field and provides no fallback. The test fixture shortens the module duration only to fit the campaign window; source awards and Field definitions remain unchanged.

- To Serve and Protect now checks its four distinct +25-XP picks against held Police Officer, Police Tactical Officer and Detective Field skills. If a qualifying Field's provenance is missing, the app flags manual review while still enforcing four distinct picks. The supplied rule specifies no fallback; saved picks retain their existing format and are tested on restore.

- Character save/restore regression now covers Solaris Insider's no-Internship fallback and Internship Field choices, a repeated Insider's −100 XP In For Life, and unresolved Internship provenance. The fixture adds Solaris residence and shortens Insider duration solely to fit both paths into the campaign window; award and Field rules remain bundled.

- Solaris Insider now validates six distinct +25-XP picks against actual Solaris Internship Field skills, or against the Communications, Manager and Politician Field definitions when no Internship was taken. Missing Internship or fallback provenance is flagged for manual review. Repeats add −100 XP In For Life; the saved-pick format is unchanged and restoration is tested.

- Full bundled character round-trip now covers Solaris VII Games and a repeat, preserving the six Military Field picks and the repeat's −150 XP In For Life. It also checks rejection when a pick is supplied only by Officer Training and manual deferral for unresolved Tech Field provenance.

- Solaris VII Games now checks six distinct bonus skills against known acquired Military Fields, excluding Officer Training, when all held Field categories and provenance are known. Where a held Field could be an unclassified Tech Field or lacks provenance, the app retains the picks and explicitly defers membership to manual review. The supplied Markdown has no comprehensive Tech Field category, so no inferred Tech classification was added. Existing saved pick structure is unchanged.

- Solaris VII Games now recognizes the core-listed MechWarrior, Cavalry and Battle Armor training Fields for its prerequisite and applies the source's −150 XP In For Life on repeat. The six +45-XP picks still require manual Tech/Military Field checking; the supplied core Field list does not define a separate Tech category. The UI states the limitation.

- S08: core pp. 69, 79, 81 confirm Advanced Elemental EDG −30 and one intact trait pair for Scientist Caste Service and To Serve and Protect. Invalid prior option IDs require reselection on restore.
- S04: Tour of Duty lasts five years in campaigns 3100–3132, three otherwise (Era Report: 3145 p. 193). Dark Age p. 27 only distinguishes before/after the Blackout; corrected transcript lines 353–359.
- Tour of Duty mixed-Field audit: civilian Field skills are excluded from the known Military Field list; missing Military Field provenance remains manual. Fixed unresolved provenance so it no longer bypasses the selected-count and distinct-skill checks. Existing count/legacy round-trip coverage remains in place.

- Full bundled character round-trip now covers Tour of Duty after choice-bearing Sibko Cavalry, two valid awards, invalid selection after reload, and a legacy save without the award count (which retains its two choices but defaults to ten and remains incomplete).

- Tour of Duty now supports choosing zero through the source maximum of six/seven/ten +25-XP skill awards. When all held Military Field provenance is known, each selected skill must be distinct and present in those Fields; unknown Field provenance is explicitly left for manual validation. The count is saved optionally, with older saves defaulting to their former maximum. Tests cover valid/invalid picks, count changes, zero, legacy saves and restoration.

- Tour of Duty audit: core p.80 specifies skills the character possesses from Military Fields, not simply generic military skills; corrected all three core Markdown summaries. Core-listed Military and Clan Military Field IDs now imply the Tour of Duty prerequisite, replacing an ungrantable planned tag.

- Think Tank flexible XP now excludes attributes: the local core printing p.80 limits it to non-military, non-combat Traits and Skills. Corrected the core Markdown's broader category label; the Trait/Skill classification remains a manual check because no comprehensive classification was found.

- Full bundled-rules character regression now completes Freeborn Sibko/Cavalry and Civilian Job, round-trips the saved character, verifies concrete Field choices and valid awards, and rejects an invalid pick after reload.

- Bundled Clan Cavalry Field regression now selects and restores all three real choice-bearing rows and checks valid and invalid Civilian Job picks.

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

- Ghost Bear aerospace-pilot aptitude: the Aerospace Sibko Field identifies pilots. Only a MechWarrior Field Aptitude is replaced with a single Fighter Pilot skill. Ordinary MechWarrior aptitude remains unchanged. Core wording differs from Golden Century, FM:3085 and 3145.

- Historical Snow Raven Aerospace-Naval now requires the Aerospace phenotype. This 3048–3062 restriction is inferred from the supplied Golden Century and FM:3085 rules; those Era Report packages do not explicitly establish it. Tests cover matching, nonmatching, absent and unresolved phenotype state.

- Historical specialist castes: added advanced Elemental for Ghost Bear and Hell's Horses and Aerospace Naval for Snow Raven, with complete award and availability tests. Historical Clan restrictions are conservative inferences from the 3145 rules and core advanced training; Nova Cat remains excluded. Schema generation and TypeScript checks passed, as did all 497 tests.

- Smoke Jaguar: added the distinct 3048–3052 and 3053–3060 Invading Clan packages with historical warrior/civilian castes, shared Clan identity and full-award/boundary tests. Preserved the source's Distrust versus Hate Nova Cats wording and 3061 removal.

- Nova Cat: added distinct 3048–3052 and 3053–3060 Invading Clan packages and the Era Report 3062 Markdown's explicit return to core rules in 3061–3062. Historical caste exclusions and the Dark Age campaign restriction remain enforced. Complete packages and boundary tests pass.

- Ghost Bear 3048–3052: added the distinct Era Report 3052 p.160 Invading Clan package with shared historical castes and the existing Clan identity tag. Full awards and boundaries are tested; the late-invasion and core packages and unmodeled transition gap are unchanged.

- Diamond Shark, Jade Falcon and Wolf: added their core-referenced 3048–3062 Invading Clan packages and historical warrior/civilian castes from the supplied Era Report Markdown files. Full package equality and boundaries are tested; Wolf-in-Exile remains a shared Wolf origin.

- Homeworld Hell's Horses: added the shared 3048–3062 package from both Era Report Markdown files with historical castes and the existing Clan identity. Its source-prescribed +100 XP for Hate Invading Clans cancels the parent affiliation's -100 XP; the combined ledger result is tested.

- Snow Raven: added the two distinct Homeworld Clan packages for 3048–3052 and 3053–3062 from the supplied Era Report Markdown, with historical castes and the same Clan identity tag as the Invading Clan option. Raven Pride is interpreted as Compulsion following the core Markdown; full-award and era-boundary tests pass.

- Star Adder 3048–3052: added the distinct Era Report 3052 p.160 Homeworld Clan package and shared historical castes. Full-award and boundary tests preserve the distinct 3053–3062 and 3076 packages and the 3063–3075 core fallback.

- Coyote, Fire Mandrill and Goliath Scorpion: added their core-referenced 3048–3062 Homeworld Clan packages with historical warrior and civilian castes, matching the supplied Era Report Markdown files. Full package equality, languages, caste availability and era boundaries are tested.

- Cloud Cobra 3048–3062: both Era Report Markdown files reference the core package. Added the historical package with warrior and civilian castes, retaining the 3063–3075 core fallback and provisional later carry-forward; package equality and year boundaries are tested.

- Burrock 3048–3059: extended the existing package to 3048 using matching Era Report 3052 Markdown and local PDF p.160, with separate era citations and full-award/boundary/caste tests. The earlier source says absorption in 3059; the later source explicitly allows selection through 3059. Earlier years remain unmodeled.

- Blood Spirit 3048–3052: added the distinct Era Report 3052 p.160 Homeworld Clan package with shared castes, preserving the 3053–3062 version and 3063–3075 core fallback. Full-award and boundary tests cover 3047, 3048, 3052, 3053, 3062, 3063 and 3076.

- Blood Spirit 3053–3062: checked the complete Markdown package against the local Era Report 3062 PDF p.154. The omitted Small Arms +15 is now in both Markdown and application; the remaining awards match. Full-package and boundary tests pass.

- Ice Hellion now uses the core package under Homeworld Clan in 3048–3062 with shared warrior and civilian castes. Steel Viper uses distinct early and late invasion packages under Invading Clan in 3048–3052 and 3053–3062. The supplied Era Report Markdown and local PDFs pp.160/154 agree. Both parent Clan affiliations are now available from 3048.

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
- Sibko sequence: Freeborn and Trueborn require an immediately following Stage 4; wrap-up is blocked even if no Stage 4 fits, and incompatible saved sequences are reported. The supplied core PDF p. 67 explicitly requires a Clan-affiliated Stage 4 after [Freeborn Sibko](../atow-transcripts/rules/atimeofwar/childhood.md#freeborn-sibko); the general p. 68 note does not cancel it. The first follow-up checks both current and Clan eligibility. Tour is Clan-only. General modules require player confirmation, saved with the choice and reset on module or option change.

- F01 partial: Ghost Bear has distinct ER:3052 and ER:3062 packages with shared castes. After 3080 use Dominion Clansman.

- F01 partial: Star Adder now has the distinct ER:3062 3053–3062 package with shared warrior/civilian castes. The full package and boundaries are regression-tested.

- F01 partial: Burrock's shared invasion-era package and castes are selectable in 3048–3059; 3060 is excluded per the later source. Earlier years remain unmodeled, not historically unavailable.

- F07 partial: phenotype timelines expose source-named bonus traits and aptitude labels. The printed Aerospace label is retained; see S10 for the training-field link.
- F07 further partial: canonical `resolveExperience` includes fixed-level phenotype traits before opposed-trait resolution, with their XP excluded from the ledger total. See F06/F07 below for historical bonuses. Aerospace cancellation and wrap-up buy-off/undo are covered; stage stat prerequisites are deferred to the resolved character ledger, and a regression test protects a stage requirement satisfied by a free phenotype trait during wrap-up. Other edge cases remain. Elemental and MechWarrior aptitude matching uses source-defined fields and displays TN −1 on matching skills; Aerospace uses the same matching logic (S10). The fields are currently available from the 3076 core snapshot only, and unresolved field choices stay unknown rather than matching all alternatives.
- F01 further partial: core Invading Clan packages now include Diamond Shark, Ghost Bear, Hell's Horses, Jade Falcon, Nova Cat, Snow Raven and Wolf; Homeworld packages include Blood Spirit, Star Adder and Steel Viper. These use a shared four-civilian-caste overlay set also reused by Nova Cat District. Core p. 59 limits the post-3075 exclusion to Invading Clan ProtoMech service entry, not all Warriors. The core package carry-forward is provisional, not a verified era transition. Nova Cat's core option carries the Dark Age campaign restriction requiring Combine affiliation.
- F01 historical Blood Spirit: 3053–3062 uses the distinct ER:3062 package and shared warrior/civilian castes. A 3060 Blood Spirit Aerospace origin reaches the historical advanced ProtoMech option regardless of campaign year.
- F01 Dark Age: Inner Sphere Clan profiles now use 3145 below age 35 and FM:3085 at 35+. Hell's Horses has the 3081 hatred replacement, complete 3145 XP package and restricted advanced Elemental caste; Sea Fox and Wolf have their 3145 XP packages. A data-defined restricted choice on an open parameter supports Wolf's German/Swedish pick as one pick. The extra 25 XP for Republic-enclave warriors, rank-dependent Sea Fox restrictions, and successor affiliations remain open. Ghost Bear/Snow Raven leave this parent after 3080; Jade Falcon uses the verified ER:3145 p. 188 package below 35 (German, RFL +50, no STR, Falcon Pride -100, Reputation +100). Mystic displays the existing GM permission tag without requiring immediate approval; restoring the caste restores the reminder. S11: Dark Age p. 25 permits Sea Fox Aerospace-Naval in 3100–3135 only, with Aerospace phenotype and ≥300 combined Connections, Rank, Property and Bloodname XP at completion. Under-35 Inner Sphere Clan profiles start in 3100.
- S12: the publisher's [A Time of War errata v4.0](https://battletech.com/wp-content/uploads/sites/6/2025/06/92_A-Time-of-War-2024-11-17-v4.0.pdf) corrects Tech Empathy/Gremlins to affect Technician XP after character creation. Their creation-time modifiers are removed; Fast/Slow Learner and Illiterate remain active. Post-creation advancement is not implemented. The errata does not explicitly rename the S10 field.
- Ghost Bear birth affiliation now excludes the Aerospace phenotype, consistent with the core, Golden Century and 3145 transcripts. The restriction applies to that phenotype, not to freeborn Sibko in general; future Ghost Bear successor affiliations must grant the same Clan identity tag.

- M14/M22: signed negative-trait prerequisites corrected; M17/S05: both printed sources confirm the Cloister discount (700 → 600 XP) and Reputation −100 XP. Corrected the 3145 transcript and tested both.
- M01–M09: core childhood award discrepancies corrected; M08 verified including era variants (S03); M06 remains tracked.
- E01–E04, E06–E12 and E14: school and field corrections, Solaris prerequisite references, generated schema refresh. E13, E15 and E16 are now corrected for the general rules.
- Wrap-up row output binding corrected; full UI test suite now passes.
- M11–M13/M16: Agitator and Explorer corrections; Covert Operations core/Capellan/Combine corrections and Federated Suns package; Organized Crime source skills, flexible pool and Clan restriction. M13 remains partial; see M16 below for syndicate handling.
- Capellan primary 3048/3053 boundaries and 3076 Capella/Liao awards corrected. FedSuns core 3076 primary and subregions restored; Periphery March starts with core Outback package. A02/A12/A13 remain partial for subaffiliations, 2750 prerequisite and intervening dates.
- A06/A08 and the numeric/spelling portion of A11: Victoria available from 3048; core Combine Azami, Dieron and Pesht awards and 2750 Rasalhague traits corrected. Rasalhague's removal date remains unverified.
- A07/A09: St. Ives invasion-era costs and availability through 3062 corrected; Combine core and Pesht invasion-era packages and substitutions corrected. St. Ives cross-affiliation module access and unverified intervening years remain open.
- A03/F05: Capellan Dark Age affiliations resolve by campaign age, using the 3145 package below 50 and the 3085 package from 50; Chesterton and Tikonov are excluded before 3135. Context reaches initial and later affiliation choices; other affiliations and contextual rules remain open.
- F05: Federated Suns age profiles use 3145 below 50 and 3085 at 50+; the obsolete 3145 primary prerequisite is removed. S06: Dark Age pp. 23–24 confirm the same age split for the Combine, with Dieron and Nova Cat campaign dates in both profiles; Nova Cat caste and Rasalhague removal are not complete.
- A10: verified Swedenese is distinct from Swedish. ER:3145 p. 185 inherits the core Combine language list (p. 54), not a free Nova Cat language. Restored Swedenese in the third slot.
- F01: added a separate, data-defined affiliation overlay selector with XP, tags, and backwards-compatible save/load. Nova Cat has its eight source-listed castes plus Mystic, tagged `rule:gm-permission`. This tag marks a GM-dependent choice but does not verify or enforce approval. The supplied Mystic modifiers are additional; the underlying caste definition is not supplied. Other Clan affiliations, caste prerequisites, phenotype restrictions, and sub-castes remain open.
- F01: caste identities now imply warrior, scientist/technician, and warrior/merchant categories; source-backed caste-only module requirements use those instead of fake field tags. Freeborn Sibko phenotype exemption and Nova Cat advanced/naval caste exclusions are covered by tests. Do not add blanket phenotype restrictions to freeborn characters.
- F01/F05: `era:dark-age` defines a reusable year range; tag requirements select `birth`, `module`, or `campaign` via `Year`. Existing `If`/`Then` prerequisites apply the 3101–3145 ProtoMech restrictions to the campaign year; an absent year leaves the condition unknown. TankWarrior uses the birth rule: ER:3145 p. 189 says born after 3106; Dark Age p. 25 says created after 3106. Under the campaign interpretation, both agree for age A when campaign >= 3107 + A. At ages 16–34 in campaigns 3107–3145, 266 of 741 year/age pairs satisfy both; 475 satisfy only the campaign reading. The pre-3135 penalty is additional (-100 Reputation total); sub-caste modifiers replace the base set.
- User rejected a separate `CampaignRestrictions` mechanism and then the campaign-specific era tag. The current design uses `Years` ranges on reusable `era:*` tags, evaluated by ordinary tag requirements with an explicit `Year` selector. Existing `Or` supports overlapping eras. Birth phenotype evaluation supplies the birth year; module contexts distinguish birth, module start and campaign start. Do not treat an unknown year as a non-match.
- Stages 1–4 now share a typed `campaignYear` input on `StageComponent`; Stage 3 receives the value directly rather than subscribing to a separate observable. Stage 0 does not extend that base and retains its own input.

## Recommended next work

**F10:** [Companion pp. 76–77](../atow-transcripts/rules/atimeofwar/character-creation.md#random-life-events-table) uses starting XP, named affiliations and tags through the rolling stage. Event XP changes stats, not the spending pool. Vitals includes a separate single-roll points-only calculator. Full points-only creation is F12.

**Next: Covert Operations (M13).** Check the remaining House and FRR training paths and the alternative Tour of Duty entry (Connections or Leadership 150 XP). Retain existing Field-pick checks.

**M13 — orders and Periphery:** [Police Academy and Family Training](../atow-transcripts/rules/atimeofwar/higher-education.md#repeating-stage-3) both qualify for [Covert Operations](../atow-transcripts/rules/atimeofwar/real-life.md#covert-operations). Both orders restore Interrogation +75 without FedSuns Investigation +65. [Post-Jihad ComStar](../atow-transcripts/rules/fieldmanual3085/role-playing.md#comstar) loses Military Academy in 3082, not Police Academy. Franklin Fiefs, Castilian and Marian police paths restore Interrogation +65; [JàrnFòlk](../atow-transcripts/rules/atimeofwar/affiliations.md#deep-periphery) use Family Training and Basic Training instead. School prerequisites tested separately at Connections 0/1 and Marian Citizenship 1/2; these are stage snapshots, not complete XP builds.

F01: [ER:3062 p. 154](../atow-transcripts/rules/erareport3062.md#the-clans) ends the report overrides in 3062. Use creation year for both invasion reports, the core roster in 3063–3075 and [FM:3085](../atow-transcripts/rules/fieldmanual3085/role-playing.md#inner-sphere-clans) redirects after 3080. A 3062 birth in a 3083 campaign now reaches Dominion/Raven Alliance Clansmen. Tests cover both rosters, XP, caste availability, Ghost Bear restore, Burrock and Smoke Jaguar exclusions and Nova Cat’s 3061 change. Do not infer Inner Sphere campaign theater from the year alone for the [post-3085 Homeworld restriction](../atow-transcripts/rules/fieldmanual3085/role-playing.md#homeworld-clans).

N03: [Golden Century Notes](../atow-transcripts/rules/eradigestgoldencentury.md#notes) bar ProtoMech training. Both Sibko paths exclude the Field; fixed Explorer and Dark Caste choices, flexible skill selections and saved Wrap-up XP now exclude Gunnery/ProtoMech and Piloting/ProtoMech. Shared skills such as Sensor Operations remain available. [Core Clan Military Skill Fields](../atow-transcripts/rules/atimeofwar/higher-education.md#clan-military-skill-fields) supply all five Aerospace awards at 50/80 XP via Sibko, not general early Field access. No independent Golden Century roster was found. Keep N03 partial for that evidence, Mongoose dates and the Hell’s Horses conflict (S07).

N03: [Stage 4](../atow-transcripts/rules/eradigestgoldencentury.md#stage-4), printed p. 19: campaign opt-in gates nine exclusions even for pre-2800 module entry. Cloister opens in 2831 and Seeker in 2851 by module entry, not campaign year. Dark Caste retains its core prerequisites. Removed blanket calendar gaps including ComStar options and the unsupported Diamond Shark-only [Merchant](../atow-transcripts/rules/atimeofwar/real-life.md#merchant) override. Tested ordinary rosters, Warrior and Dark Caste Civilian Job XP restoration and rejected Agitator drafts.

N03: [Stage 3](../atow-transcripts/rules/eradigestgoldencentury.md#stage-3), printed p. 19: Warriors skip this stage. Corrected the transcript to reflect school categories, not the Stage 2 Military School module. The [core Military Schools](../atow-transcripts/rules/atimeofwar/higher-education.md#military-schools) include Family Training and Officer Candidate School alongside Military Academy and Enlistment. These and both Intelligence/Police schools are excluded for non-Warriors. Tested stage offer, picker, permitted and rejected restores, Dark Caste and ordinary school rosters.

N03: [Life Modules](../atow-transcripts/rules/eradigestgoldencentury.md#life-modules), printed p. 19: the campaign opt-in excludes Born Mercenary Brat and Nobility (Stage 1) and Mercenary Brat (Stage 2), even after the Dark Caste change. Checked 2799–2801 and 2949–2951, earlier childhood years, ordinary Capellan choices and restore notices for blocked modules.

N03: [Dark Caste](../atow-transcripts/rules/eradigestgoldencentury.md#homeworld-clan-all-clans--golden-century) is a Stage 0 alternative to caste XP, not a separate birth origin or the Stage 4 module. Keep Clan birth and language; use the [core Pirate](../atow-transcripts/rules/atimeofwar/affiliations.md#pirate) package from the 3076 core snapshot as the final affiliation. [Changing Affiliations](../atow-transcripts/rules/atimeofwar/affiliations.md#changing-affiliations) halves each resolved award and each cost (25 + 25), rounding down. Only final restrictions apply. The existing overlay save holds Pirate picks. No further affiliation picker in this profile. Tested 2800 and 2950, restore and return to a standard caste.

N03: Printed p. 19 bars [Wolverine](../atow-transcripts/rules/eradigestgoldencentury.md#wolverine). All 20 Clan entries reviewed: 18 selectable origins, Widowmaker uses Wolf, Wolverine excluded. The Stage 0 picker matches the full list at 2800, 2801, 2949 and 2950. Mongoose dates and Hell’s Horses wording remain provisional.

N03: [Widowmaker](../atow-transcripts/rules/eradigestgoldencentury.md#widowmaker) requires [Wolf](../atow-transcripts/rules/eradigestgoldencentury.md#wolf), not a separate origin. Printed p. 19 confirms three +5 skill picks, distinct from later Invading Clan awards. Tested picker guidance, exclusion of Widowmaker and Wolf-in-Exile, and restored picks at both campaign endpoints.

N03: [Steel Viper](../atow-transcripts/rules/eradigestgoldencentury.md#steel-viper) reuses the Homeworld timeline and conditional Warrior overlay. Printed p. 19 confirms Survival/Any +15 and Trueborn for all four Warrior sub-castes, not civilians. Tested restored XP and requirements at both campaign endpoints.

N03: [Star Adder](../atow-transcripts/rules/eradigestgoldencentury.md#star-adder) reuses the Homeworld timeline and eight core castes. Printed pp. 18–19 confirm Clan Honor −50 and Leadership +5, distinct from 3048. Tested full XP and restored selections at both campaign endpoints.

N03: [Snow Raven](../atow-transcripts/rules/eradigestgoldencentury.md#snow-raven) reuses the Homeworld timeline and Aerospace-Naval prerequisite. Printed p. 18 gives Paranoia −200 and Zero-G Operations +15, without later Raven Pride. Tested ordinary and Naval restores and phenotype eligibility.

N03: [Smoke Jaguar](../atow-transcripts/rules/eradigestgoldencentury.md#smoke-jaguar) uses eight core castes. Printed p. 18 gives Distrust Nova Cats −75 plus either Hate Clan Mongoose or Reputation −100. Tested both restored choices and their exclusions at opposite campaign endpoints.

N03: [Sea Fox](../atow-transcripts/rules/eradigestgoldencentury.md#sea-fox) uses eight core castes and Protocol/Diamond Shark +10 as printed on p. 18. The 2985 rename is outside 2800–2950. Tested the picker and restored XP at both endpoints. Review Stage 4 Merchant separately: its 2800 prerequisite names Diamond Shark, not Sea Fox.

N03: [Nova Cat](../atow-transcripts/rules/eradigestgoldencentury.md#nova-cat) uses the eight core castes in 2800–2950. Printed p. 18 confirms INT and EDG +25 each, not the later Invading Clan attributes. Tested the full package and restored Sixth Sense and Vision Quest at the campaign endpoints.

N03: Printed p. 18 (PDF page 2) confirms [Mongoose](../atow-transcripts/rules/eradigestgoldencentury.md#mongoose) WIL +10 and [Ice Hellion](../atow-transcripts/rules/eradigestgoldencentury.md#ice-hellion) Combat Sense +50. Corrected the omitted award and transcript range (pp. 17–21). Mongoose uses the digest campaign window, with eight ordinary castes. [Sarna](https://www.sarna.net/wiki/Clan_Mongoose) lists 2807–2868 as faction history, not a character-origin rule. No separate picker cutoff appears in the supplied excerpt. Historical availability and post-absorption origins remain manual review.

N03: [Jade Falcon](../atow-transcripts/rules/eradigestgoldencentury.md#jade-falcon) uses a separate Homeworld identity and the eight ordinary castes. Campaigns 2800 and 2950 round-trip with Falcon Pride −100 and Hate Clan Wolf −50, not the later Invading Clan Hate Steel Vipers award.

N03: [Ice Hellion](../atow-transcripts/rules/eradigestgoldencentury.md#ice-hellion) uses the eight ordinary castes. Campaigns 2800 and 2950 round-trip with Clan Remembrance +35 (+25 Homeworld and +10 Ice Hellion), Survival/Arctic +10 and no later Swimming award.

N03/S07: [Hell’s Horses](../atow-transcripts/rules/eradigestgoldencentury.md#hells-horses) adds Advanced Elemental in campaign 2871. The printed note describes Ghost Bear hatred of Hell’s Horses, but marks Hate Ghost Bears with the asterisk. Pending manual review, apply Hate Fire Mandrill −100, Reputation −50 and Impatient −50 through 2921, replaced by Hate Ghost Bears −200 in 2922. Both packages round-trip. The transcript retains the printed conflict.

N03: [Goliath Scorpion](../atow-transcripts/rules/eradigestgoldencentury.md#goliath-scorpion) uses the eight ordinary castes, Necrosia Addiction −75, Nostalgic −25 and one of four +50 trait choices. The separate +10 secondary XP offers Russian to everyone and Battle Language only to warriors. Caste restores before Clan XP. Changing to Merchant removes Battle Language from both language choices, awards Russian +10 and retains the Interest aptitude specialty.

N03: [Ghost Bear](../atow-transcripts/rules/eradigestgoldencentury.md#ghost-bear) uses campaign year for [Advanced Elemental](../atow-transcripts/rules/eradigestgoldencentury.md#notes) from 2871 and Hate Hell’s Horses −200 from 2922 (previously Distrust Hell’s Horses and Hate Clan Wolf −100 each). Both cutoffs are exclusive. Art and caste XP round-trip. The shared identity bars Aerospace phenotype; Aerospace Sibko uses MechWarrior instead. Birth through 2900 grants no aptitude. From birth 2901, choose one skill from the Sibko Field grant, not a campaign-year Field lookup. The grant references the 3076 core list; an independent historical Field list remains unverified.

N03: [Fire Mandrill](../atow-transcripts/rules/eradigestgoldencentury.md#fire-mandrill) uses the eight ordinary castes. WIL +25, one other attribute −20, one +100 trait, one of six secondary languages +20 and one +10 skill. Edge, Chinese and Tactics/Infantry round-trip with Sixth Sense in 2800 and Natural Aptitude/Computers in 2950. The later two-skill package remains separate.

N03: [Burrock](../atow-transcripts/rules/eradigestgoldencentury.md#burrock), [Cloud Cobra](../atow-transcripts/rules/eradigestgoldencentury.md#cloud-cobra) and [Coyote](../atow-transcripts/rules/eradigestgoldencentury.md#coyote) share the eight ordinary core castes for Golden Century campaigns. Full packages tested at the campaign boundaries. Save/restore covers Burrock’s Blood Spirit penalty, Cloud Cobra’s Theology specialty, and Coyote’s Technician aptitude and Survival specialty. Later snapshots remain separate.

N03: Vitals offers Golden Century (Clan Homeworlds) only for campaigns in 2800–2950. It limits affiliation choices to Homeworld Clan without suppressing ordinary campaigns. [Blood Spirit](../atow-transcripts/rules/eradigestgoldencentury.md#blood-spirit) uses four civilian and four warrior castes. Warrior (Other) and XP round-trip at both endpoints, including a birth in 2775. Leaving the era or toggling off clears incompatible choices. Campaign date selects the package, not the phenotype. Module restrictions and Dark Caste remain separate.

N03 partial: [Homeworld base](../atow-transcripts/rules/eradigestgoldencentury.md#homeworld-clan-all-clans--golden-century) costs 50, English only, Distrust −200 (no Hate Invading Clans), Remembrance and Protocol +25 each. Property and Extra Income barred; Title requires Trueborn. Reuse [core p. 61 caste XP](../atow-transcripts/rules/atimeofwar/affiliations.md#clan-castes) via civilian and warrior overlays. [Notes](../atow-transcripts/rules/eradigestgoldencentury.md#notes): no ProtoMech; Advanced Elemental only Ghost Bear/Hell’s Horses after 2870; Naval only Snow Raven Aerospace; Steel Viper warriors require Trueborn. Check Ghost Bear substitution separately. Dark Caste requires a change to Independent/Pirate, not a starting non-Clan choice.

**Lyran Commonwealth (N02):** [Era Report 2750 pp. 151–152](../atow-transcripts/rules/erareport2750.md#lyran-commonwealth) and the 3076 Alliance share a timeline but use separate campaign profiles. Print confirms Alarion and Furillo, Career +15 and Natural Aptitude as a Trait. Coventry and Tamar use all five Lyran languages; Coventry's Rim Worlds choice includes English and the four secondaries (p. 153). No intervening years inferred.

**Free Worlds League (N02):** [Era Report 2750 p. 151](../atow-transcripts/rules/erareport2750.md#free-worlds-league) gives Stewart instead of Andurien, German instead of Romanian, and Protocol/Free Worlds League +25. Marik has Equipped and Wealth +50 each (corrected transcript). The [replacement rule](../atow-transcripts/rules/erareport2750.md#affiliations) on p. 149 means the core Implant penalty belongs to the 3076–3079 profile, not the League identity. Only the 2750 snapshot is covered for the Star League era.

**Other Periphery States (N02):** [Era Report 2750 p. 153](../atow-transcripts/rules/erareport2750.md#other-periphery-states--star-league-era) uses the Major Periphery identities for Canopus, Outworlds and Taurian only. All three share Hatred of the Star League −100 and Equipped −50 instead of core flexible picks. Outworlds adds Equipped −50 and Taurian adds +75. Their +15 language picks exclude primary English. Campaign 2750 is a snapshot, not a historical boundary.

**Rim Worlds Republic (N02):** [Era Report 2750 p. 153](../atow-transcripts/rules/erareport2750.md#rim-worlds-republic) gives four provinces for the 150 XP Periphery affiliation. Corrected Apollo to Computers and Protocol/Rim Worlds in the transcript. The +50 attribute choice excludes EDG only. Timbuktu combines both secondary-language lists (pp. 152–153); Finmark includes Sami instead of Japanese. Campaign 2750 only, not a historical start or end date. The [fall of the Republic](../atow-transcripts/rules/erareport2750.md#factions-to-fall) gives no absolute cutoff; keep Age of War's Major Periphery option separate.

**Terran Hegemony (N02/M13):** [Era Report 2750 p. 152](../atow-transcripts/rules/erareport2750.md#terran-hegemony) gives four origins, not habitat restrictions. Campaign 2750 only; birth in 2750 does not extend availability. Check Language/Any Other is not English manually. Computers/Any uses the catalog’s unspecialized Computers. Age of War and post-collapse holdouts remain separate. [Covert awards](../atow-transcripts/rules/atimeofwar/real-life.md#comstar--word-of-blake--terran) use the core package for the [2750 campaign](../atow-transcripts/rules/erareport2750.md#life-modules) even for earlier Stage 4 entry. All four origins qualify after Police Academy; a Belter restores Police Officer and Covert Operations with Interrogation +75. The ordinary 2788 entry boundary is unchanged. Core PDF page 38 confirms Computers +50 without a subskill; corrected the transcript to match print and existing data.

**Free Worlds League (N01/M13):** [Core p. 56](../atow-transcripts/rules/atimeofwar/affiliations.md#free-worlds-league) gives Regulan History, +215 Combat Sense for Andurien and two other skills for Other FWL Worlds. All five origins round-trip. Core League birth applies −100 Reputation once on acquiring Implant/Prosthetic at +1 TP, not for fractional awards. [FM Fallen Factions](../atow-transcripts/rules/fieldmanual3085/role-playing.md#fallen-factions) says unavailable after 3079 but also refers to campaigns before dissolution; use 3079 inclusive for the core campaign profile. Earlier eras, advancement across dissolution and successor packages remain separate. Police Academy training unlocks League Covert awards; Independent replaces them.

**ComStar/Word of Blake (N01/N05/N06):** [Core p. 64](../atow-transcripts/rules/atimeofwar/affiliations.md#comstarword-of-blake) gives two orders, not six ranks. Both cost 50 XP on top of full birth benefits. Choose an order alongside birth or join later. FM Dominion natives and expatriates incur the ComStar penalty once, including with declared service. [FM p. 238](../atow-transcripts/rules/fieldmanual3085/role-playing.md#comstar) replaces core after 3081; Word of Blake ends then per Fallen Factions. FM excludes military schools and Tour of Duty, not ComStar Service. Check unclassified military modules and nearest-state language/Protocol manually. [Dark Age](../atow-transcripts/rules/eradigestdarkage.md#comstar) uses FM at 50+ and [3145 p. 192](../atow-transcripts/rules/erareport3145/affiliations.md#comstar) below 50, with military penalties for subsequent Academy or Tour. Earlier era packages remain separate.

**Independent (N01):** [Core p. 63](../atow-transcripts/rules/atimeofwar/affiliations.md#independent) supersedes the erroneous transcript exchanges and Clan ban. All seven origins round-trip from the 3076 snapshot. Mercenary is Stage 0 only; later service is recorded separately for FRR and Dominion. Spacer has Natural Aptitude/Zero-G Operations and a separate skill award. Tortuga uses Taurian/FedSuns languages and −50 Reputation. Check nearest-state secondary languages manually for Generic, Pirate and Spacer. Astrokaszy Streetwise prints +10 CP, interpreted as XP.

**Dominion (F01/N05/N06):** [FM:3085](../atow-transcripts/rules/fieldmanual3085/role-playing.md#hybrid-factions) permits selection from 3072, not the 3052 replacement listing. Clansman moves from Invading Clans in 3081; the core FRR option stays distinct. [3145](../atow-transcripts/rules/erareport3145/affiliations.md#rasalhague-dominion) replaces FM below age 35 in Dark Age campaigns and drops Expatriate. Both profiles provide English and Swedish, native Freeborn access and trait limits. Aerospace Sibko uses MechWarrior and one saved Fighter Pilot aptitude skill. The 3145 military-service checkbox records membership independently of affiliation changes; the Reputation penalty applies only once.

**Raven Alliance (F01/N05/N06):** [FM:3085](../atow-transcripts/rules/fieldmanual3085/role-playing.md#raven-alliance) uses 3075 for selectable formation, not the 3073 replacement listing. Snow Raven Clansman follows the 3080 Invading Clan cutoff. [Dark Age](../atow-transcripts/rules/eradigestdarkage.md#inner-sphere-clans) uses [3145](../atow-transcripts/rules/erareport3145/affiliations.md#raven-alliance) below age 35 and FM otherwise. Shared castes include naval and ProtoMech; S11's extra condition is Sea Fox only. Outworlds Native uses Freeborn module eligibility throughout FM, only after Sibko in 3145. Military School and military/Officer schools are barred after 3080. Retain both FM Protocol awards; POV is unresolved and Inexperienced has no supplied trait mechanics.

**FM:3085 F01/M19:** [After 3080](../atow-transcripts/rules/fieldmanual3085/role-playing.md#additional-clan-character-notes), check the training stage start, not the campaign or the fixed Field source year. The three-Clan limit applies to Sibko, Pilot Training, the Warrior Field and positive stage Gunnery/Piloting awards. Both Nova Cat origins count; the narrower [Pilot Training prerequisites](../atow-transcripts/rules/atimeofwar/real-life.md#protomech-pilot-training) and Dark Age campaign rules still apply. S09 preserves advanced Blood Spirit training through 3080. Pilot Training grants five named Field skills rather than arbitrary picks. Nova Cat uses the FM snapshot from 3085; an earlier transition is unverified.

**M19/F01:** [Core Clan castes](../atow-transcripts/rules/atimeofwar/affiliations.md#clan-castes) give ProtoMech its own Warrior identity with standard Aerospace XP. Training opens in 3060; entry into play starts in 3062. Core Invading Clan service entry is recorded separately (through 3075, Jade Falcon 3062–3068); the combined Wolf choice identifies Wolf-in-Exile only. Both Snow Raven Aerospace castes retain optional schooling on both Sibkos. Neither branch note requires an exact origin caste match, so no general lock was added.

**M19 naval schooling:** [Freeborn](../atow-transcripts/rules/atimeofwar/childhood.md#freeborn-sibko) and [Trueborn](../atow-transcripts/rules/atimeofwar/childhood.md#trueborn-sibko) Aerospace can spend 20 flexible XP per Pilot Field skill, with no extra rebate, two extra years and a final 300 Rank XP minimum. Ordinary Trueborn Aerospace no longer adds two years. We interpret the exception as waiving prior DropShip training for JumpShip/WarShip, not attribute or TDS checks. This is separate from the Snow Raven caste.

**Steel Viper:** Both historical and Homeworld Steel Viper origins finish [Trueborn Sibko](../atow-transcripts/rules/atimeofwar/childhood.md#trueborn-sibko) one year earlier (p. 70). Cutoffs and restoration use the adjusted duration; Freeborn is unchanged.

**M19/F01 partial:** Granted Fields supply their own prerequisites at the award rules year. [Core pp. 59–61](../atow-transcripts/rules/atimeofwar/affiliations.md#invading-clan) restore ordinary 3076 Warrior choices, advanced Elemental for Ghost Bear and Hell's Horses, and Aerospace-Naval for Snow Raven with Aerospace phenotype. Steel Viper Warrior choices require Trueborn. Shared caste XP follows the printed table. Do not equate the 3060 training date with 3062 entry into play or assume service entry equals birth or campaign year. See the later caste and service checks above.

**Named Field pickers (M20/F02):** Without Internship, [Solaris Insider](../atow-transcripts/rules/atimeofwar/real-life.md#solaris-insider) uses Communications, Manager and Politician. [Merchant](../atow-transcripts/rules/atimeofwar/real-life.md#merchant) uses Merchant and Merchant Marine, adding Manager for six-pick options. Resolved Warrior Fields form a separate alternative for Warrior-Merchants; unresolved eligibility remains manual. Character round trips cover fallback Protocol, Free Trader Streetwise and Technician subskills, and XP.

**Resolved Field pickers:** [Washout](../atow-transcripts/rules/atimeofwar/real-life.md#clan-warrior-washout) uses two distinct skills (−30 each) from the preceding Sibko branch. We interpret the branch as separate from Basic Training, including Freeborn Infantry per core p. 68. [Solaris Insider](../atow-transcripts/rules/atimeofwar/real-life.md#solaris-insider) pools resolved Internship skills for six distinct +25 picks. Missing records remain manual. Both have character restore coverage.

**Cloister Training (M20/F02)** is independent of Sibko and Washout. Core PDF p. 75 says three Clan Warrior Fields, not three skills; the [transcript](../atow-transcripts/rules/atimeofwar/real-life.md#cloister-training) now preserves this. The app interprets the 75 XP as three distinct skills at +25 each across held Warrior Fields, including Clan Basic Training (core p. 85). This is not errata. Module tests cover 3076 and 3101; a bundled Hell's Horses Warrior character restores Basic Training and Cavalry picks with their XP. Keep unresolved eligibility manual; do not require prior training or three held Fields.

**M16:** Each Organized Crime occurrence binds Career +100 and Language +50 to one reviewed pair. Editing either removes both awards until reconfirmed. Approval applies only to the selected primary/subaffiliation. The [core note](../atow-transcripts/rules/atimeofwar/real-life.md#organized-crime) supplies no mapping, so appropriateness is player-confirmed, not automatically verified. Tests cover drafts, restore, repeats and Clan Dark Caste restrictions.

**A01 and XP restore completed:** Chesterton now has one timeline (through 3039 and again from 3135). Invalid XP choices are reported and cleared rather than saved again or silently replaced.

**Pilot and officer fields:** Combat aircraft now grants Air Vehicle directly; civilian VTOL remains an explicit choice. Combat aerospace no longer imposes TDS independently of training. Officer Training requires both an explicit Officer choice and Rank +4 TP or higher.

**E16 / F08:** The summary stores an optional enlisted/officer track separately from pooled Rank XP. General grades are E1–E12 and O1–O12. Stage 3 defers the officer tag so the qualifying field can be selected and restored. Wrap-up requires the correct track; Rank TP can be increased there. Faction titles, organizational identities, multiple simultaneous ranks and special grade exceptions remain F08 work.

**N01/M13/M15 — core Free Rasalhague Republic:** [Core transcript](../atow-transcripts/rules/atimeofwar/affiliations.md#free-rasalhague-republic) packages, languages and both subaffiliations are selectable at 3076. Ghost Bear Dominion natives use Clan eligibility only in childhood. Both origins round-trip with Guerilla Insurgent (ten faction awards plus shared awards and 180 flexible XP). Restored tags also select Covert awards when the test supplies Police Academy training. The one-time −100 Reputation on joining a mercenary command uses the service declaration, not an affiliation change. The Combine district remains separate.

**FRR dates (N04):** 3076 is a core snapshot, not a historical start/end claim. Enter the 3052 and 3062 variants separately. Reconcile the [FM:3085 replacement note](../atow-transcripts/rules/fieldmanual3085/role-playing.md#fallen-factions) naming 3052 with the later FRR packages before extending availability.

**Sequence and Field XP:** M21/F03 fixed: repeated Stage 4 flexible pools retain all categories and conditions; fixed Attributes and Traits do not repeat. Washout already checks the immediately preceding Sibko, including restore. M18: Tour checks each held Military Field occurrence, with missing or empty skill groups flagged for manual review. Shared checks also cover other Field-linked picks. Civilian Job still requires four distinct picks when a Field is held but unresolved. Sibko rebates now use per-grant rates and shared Field sizes. The old option rebate is the frozen amount embedded in legacy flexible XP; do not pay it twice.

**Dark Age campaign prerequisites (M10, M06, E05) implemented.** Born Mercenary Brat uses campaign years 3101–3131 (EDG 4+, cost 245, Reputation −75); absent campaign uses core and 2750 remains distinct. Adolescent Warfare exclusions end before 3132; border guidance includes 3132. Family Training is a military-only school; Republic Splinters need Connections 1+ in 3133–3135. No civilian schools changed.

**Origin coverage (N01/N06):** Crucis March is selectable. Independent/Mercenary unlocks Born Mercenary Brat. The 2750 Hegemony grants Terran origin. Dark Age Terran, Core Republican, Republic and Splinter packages are missing, not selectable bundled packages. Tests supply these facts directly. Wire them when adding the missing affiliations, including Outer Prefecture ancestry for Splinters, and retest actual selections.

Keep Stage 2 Mercenary Brat (M08/S03) separate: the two 575 XP alternatives apply EDG −25 **or** Reputation −25, never both. Tour duration (S04), Cloister cost (S05) and the Aerospace Warrior mapping (S10) are resolved. The ComStar 3101/3102 discrepancy is separate; retain 3102 pending evidence.

### Remaining batches

- **F01 historical classification:** The core fallback is not evidence of individual migration dates.
  - Keep classification separate from XP. [Steel Viper's 3061 expulsion](https://www.sarna.net/wiki/3061) did not end its printed Invading package early. [Hell's Horses migration](https://www.sarna.net/wiki/Clan_Hell%27s_Horses) began in 3070; [Snow Raven contact](https://www.sarna.net/wiki/Raven_Alliance) in 3063 was not an affiliation change. Core (3rd printing, PDF page 26) lists both among the seven territorial Clans by 3075. These are historical bounds, not explicit picker cutoffs.

- **Trait identities and module packages (M13, F08):** Covert faction availability, individual modification identities, faction-specific ranks and titles. Do not rebuild existing Covert field picks.
- **Affiliations (A02, A07, A09, A11–A13, A15–A16, F05):** Language options, St. Ives access, Combine profiles, FedSuns prerequisites and Commonwealth overlays. Verify Rasalhague removal and 2750–3076 transitions before assigning dates or awards.
- **Clans and phenotypes (F01, F06–F07, E17, M19):** Historical castes, Sibko eligibility, Golden Century picker coverage and historical Field lists. Preserve S09/S11; TankWarrior decision: use birth >= 3107, not a flat 3123 campaign gate. At age 16 the first eligible campaign is 3123; age 21 requires 3128. [Sarna](https://www.sarna.net/wiki/TankWarrior) led to ER:3145 p. 125 (first cohort 3106, public debut 3126), distinct from the eligibility rule on p. 189. [Alternatives](./BACKLOG.md#tankwarrior-eligibility-alternatives-f01) deferred. Campaign ruling implemented: Trueborn Sibko offers TankWarriors the core p. 68 Cavalry Field (five skills at +50, 10 rebate each) alongside Clan Basic Training, without Freeborn vehicle or flexible XP. Trueborn cost and required Stage 4 remain; 3123 is an age threshold, not guaranteed completion. The Hell’s Horses overlay requires Trueborn and standard Elemental or MechWarrior. Clan Cavalry aptitude uses the chosen Field skills; its TN modifier is suppressed before 3135. Picker, XP, rebate and restore tested at 3134–3136.
- **Character-wide effects (F09):** Era-triggered awards. Allocation limits are already verified.
- **Field follow-up (M20, F02, F04):** Cloister pools resolved Clan Basic Training and Warrior branch skills, clearing invalidated picks. Keep ambiguous Solaris Tech and Clan Warrior Fields, Civilian Job career relevance and Think Tank classifications manual. Core line 3955 concerns optional Field purchases, not a retroactive minimum after Washout.
- **Source gaps and deferred scope:** F13 still needs missing Age of War packages and development evidence for Canopus and independent Rasalhague. Keep F11–F12 (specialties, new trait purchases, aging, points-only and equipment/economy) separate from rules corrections.

**Open audit inventory:** 25 tracked finding IDs remain open or partial (no open S findings): A02, A07, A09, A11–A13, A15, A16 (8); M13, M19, M20 (3); E17 (1); F01–F02, F04–F13 (12); N03 (1). These are broad, overlapping findings, including deferred/out-of-scope features F11–F12 and source-blocked issues; they are not an exhaustive count of individual implementation tasks. Some audit descriptions are historical and superseded by completed notes above.

### Further Breakdown

#### 1. End-to-End Save/Restore Regressions

* **Blockers**
	* None
* Full bundled-rules saved-character round trips replacing remaining partial, synthetic, or mocked save/restore regression paths across modules and fields

#### 2. Modules, Fields & Picker / Classification Caveats

* **Blockers**
	* Missing Tech category definition in the supplied core Field list and unverified source sections for certain field and language rules
* Remaining mechanical fidelity checks, branches, and conditional awards across bundled modules and fields
* Think Tank non-military/non-combat Trait/Skill classification check (manual check required because no comprehensive classification was found)
* Solaris VII Games six `+45`-XP picks requiring manual Tech/Military Field checking due to missing separate Tech category
* Era-specific Free Worlds League and Lyran language restrictions remaining manual

#### 3. Affiliations, Castes & Faction Coverage

* **Blockers**
	* Save/reference ID migration needed when renaming or unifying affiliation/subaffiliation IDs
	* Unmodeled trait, caste, and faction subtypes/mechanics and missing selection axes
* Missing primary affiliations, selection axes, and unverified subaffiliation era revisions across Inner Sphere, Periphery, Clan, Terran, Independent, and ComStar/Word of Blake factions (`F01`, `N02`, `N03`, plus `RULES-AUDIT-INVENTORY.md` entries)
* Unmodeled trait, caste, and faction subtypes/mechanics (including repeated modifications and faction/rank rules)

#### 4. Era Rules & Historical Transitions

* **Blockers**
	* Missing early affiliation packages and unresolved BattleMech development dates (F13)
	* Remaining engine and data integration
* `S01` / `N02` / `F01` / `F05` / `F13`: Age of War (`2400–2570`) affiliation, phenotype, and module/field restrictions in data and engine, remaining exclusions and origins. [Stage 3](../atow-transcripts/rules/eradigestageofwar.md#life-module-restrictions) (p. 19, line 133) prints “page XX”; the following are historical proxies, not documented school openings.
  * Both military Fields unlock at school entry in the development year, subject to normal prerequisites. *XTRO: Primitives* I p. 8: Terran Hegemony 2439 and Lyran Commonwealth 2459 (Mackies); II pp. 7, 5, 4: Federated Suns 2459 (BattleAxe), Combine 2468 (Gladiator), League 2470 (Icarus; earlier replication undated). III p. 3: Capellan 2472 (Firebee prototype, not 2483 production); IV p. 3: Taurian 2481 (Toro); V p. 4: Rim Worlds 2465 (clones precede the digest p. 7 acquisition in 2469).
  * Outworlds blocked through 2570 (*Historical: Reunification War* pp. 42, 59–60; [1st Alliance](https://www.sarna.net/wiki/1st_Alliance_BattleMech_Regiment)). Other unknowns require GM review from 2439; Combine training uses the Combine date, not an independent Rasalhague rule.
  * Only FedSuns, Combine and Capellan have bundled early origins among the eight. Other thresholds are tested with supplied tags, not selectable packages. Capellan picker and restore cover changing entry year, awards and previous affiliation tags.
* `S07` / `F06` / `F07` / `N03`: Golden Century campaign, Clan and caste selection, historical Field availability and end-to-end phenotype verification.
* `A02`: Capellan subaffiliation transitions beyond the primary 3048 and 3053 packages
* `A03` / `S06`: Affiliation-specific Dark Age age and district cutoffs (including Combine ER:3145 vs. FM:3085 at age 50+ and campaign-dated Dieron and Nova Cat districts)

#### 5. Standalone Items (No Real Batching)

* **Blockers**

	* `S12`: Post-character-creation advancement modeling
	* Independent sourcing for archetype packages/scoring

* `S12`: Post-character-creation advancement modeling (including post-creation Tech Empathy and Gremlins Technician XP modifiers)
* `archetypes.json`: Independent sourcing for archetype packages and scoring beyond application guidance

## Verification and working state

N01/F10 Deep Periphery: full verification passed (796 tests, 58 files, production build); 21 focused tests passed after grouping the Periphery regressions by affiliation. Inventory: 16 primary, 83 subaffiliation identities. Existing build warnings and two equipment TOC errors remain.

N01/F10 Minor Periphery: full verification passed (789 tests, 58 files, production build). Inventory: 15 primary, 79 subaffiliation identities, 10 planned tags. Existing build warnings and equipment TOC errors remain.

N01/M13 Major Periphery: full verification passed (781 tests, 58 files, production build) with an 8 GiB Node heap. Budget and AJV warnings remain. Transcript navigation reports two unrelated equipment TOC errors for Power Packs and Rechargers.

Run `npm run rules:inventory` to compare bundled counts with the audit table, validate references and flag orphaned overlay sets. Uncited books are advisory; this does not establish source coverage.

Use the [rules-audit skill](.agents/skills/rules-audit/SKILL.md) for the audit workflow. Run `npm run rules:verify` to check schema freshness without rewriting files, type-check tools and specs, run all tests and build for production.

A05/N01/F13: 616 tests passed across 52 files. TypeScript spec check and production build passed. Angular required access outside the sandbox; initial bundle (1.16 MB), component style budgets and AJV CommonJS warnings remain. Regenerated the schema for Lyran identities.

Each correction should have source-derived regression tests, including timeline boundaries and full resolved packages where practical. Generated schemas are produced with `npm run rules:schema`; do not hand-edit them. Presence, schema validity, selectability and source correctness are distinct statuses.

Working base: 8894ae8. Check status and recent history in both repositories before resuming. Verified core tables: [Lyran Alliance](../atow-transcripts/rules/atimeofwar/affiliations.md#lyran-alliance-house-steiner) and [Master Skills List](../atow-transcripts/rules/atimeofwar/skills.md#master-skills-list).
