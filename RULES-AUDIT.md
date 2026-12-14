# Rules data audit and processing plan

Audit date: 2026-12-11. Baseline: the current checked-out rules data. No game data, schemas, or application behavior changed by this audit.

## How to read this audit

- **Verified** means the specific values identified below were checked against the supplied transcripts, not that an entire book or file is certified.
- **Correction / now** means the existing model can express the correction. Implementation is deferred as requested.
- **Addition / now** means missing ordinary records can use existing shapes; associated contextual rules may still require work.
- **Model/application work** means data entry alone cannot faithfully implement the rule.
- **Source clarification** means supplied evidence is contradictory, incomplete, or mislabeled. Do not silently choose a rule.
- A positive XP award to a negative trait can be intentional cancellation. A partial trait award is not itself an error merely because it does not buy a complete TP level.

This is a source-grounded discrepancy and coverage audit, **not an exhaustive certification of every XP award, prerequisite, skill rating, and historical boundary**. Unverified items remain explicitly open. The [source-section inventory](./RULES-AUDIT-INVENTORY.md) identifies affiliation/caste sections independently of existing JSON; an inventory match means a record exists, not that it is correct.

References below use transcript line numbers, not printed page numbers. Resolve discrepancies against an authoritative printing/errata before changing disputed values. No external research was used.

## 1. Current inventory and verification

| Data | Present | Audit result |
| --- | ---: | --- |
| [Affiliations](./src/rules/affiliations.json) | 5 primary; 36 subaffiliation identities | Capellan, Combine, FedSuns and two Clan parents; many era transitions and source affiliations remain unverified or absent. |
| [Modules](./src/rules/modules.json) | 48 | 11 Stage 1, 12 Stage 2, 25 Stage 4, including DOME. Naming coverage is much better than mechanical fidelity. Branches/conditional awards are present but incomplete. |
| [Fields](./src/rules/fields.json) | 52 | Ordinary civilian/police/military fields and Clan Elemental/MechWarrior are populated; four named Clan fields remain absent. Several skill lists/prerequisites differ. |
| [Schools](./src/rules/schools.json) | 10; 3 training levels | All ten named core schools exist. Several awards, durations, and field offerings differ. |
| [Catalog](./src/rules/catalog.json) | 120 stats; 3 kinds; 4 phenotypes | Eight attributes, named skill/trait catalog and core phenotype attribute tables present. A catalog label is not full trait/skill implementation. |
| [Defaults](./src/rules/defaults.json) | Universal awards, vitals, stages | Eight +100 attribute awards, English +20, Perception +10 correct; affiliation language +20 is separate in affiliations. Together these represent the source's 850-XP universal awards. |
| [Life events](./src/rules/life-events.json) | 11 outcomes; 10 modifier rules | Dice and all four stage XP columns match the supplied table. Allocation restrictions do not. |
| [Books](./src/rules/books.json) | 11 | Dark Age is missing; Companion, House Arano and Best Guess are also registered. Registration is not coverage. |
| [Archetypes](./src/rules/archetypes.json) | 20 | Labels exist; complete archetype packages/scoring cannot be certified from the supplied excerpts. Treat scores as application guidance unless independently sourced. |
| [Tags](./src/rules/tags.json) | 16 planned; 1 exclusive group | Caste choices now grant caste identity and category tags; planned identifiers still do not grant selectable affiliations, fields, or residence. |
| [Schemas](./src/rules/schema/) | All 11 supplied schemas | Current generator output matches committed schemas; every bundled file passes schema validation. Semantic/source defects below still pass. |

### Specific verified portions

- Core Capellan primary package at 3076: cost 150; WIL +50; Exceptional Attribute/EDG +100; Paranoia -100; secondary language +10; Protocol +10; Martial Arts +5. [AToW lines 455–474](../atow-transcripts/atimeofwar.md).
- Core Combine primary numeric awards at 3076 and its +10 weapon choice are represented. Language identity problems are separate below. [AToW lines 534–598](../atow-transcripts/atimeofwar.md).
- Capellan primary numeric packages at **3052** and **3062** match the respective tables. Their applicability starts too late; see A02. [3052 lines 278–297](../atow-transcripts/erareport3052.md), [3062 lines 330–349](../atow-transcripts/erareport3062.md).
- Core Normal Human, Aerospace, Elemental, MechWarrior attribute modifiers/maxima match the transcript phenotype table. This does not verify bonus traits, aptitudes, or historical phenotype rules. [AToW lines 5082–5123](../atow-transcripts/atimeofwar.md).
- Catalog trait TP ranges match the named trait-type headings, including Natural Aptitude's skill-dependent 3/5 TP values. Subtype tables, multiplicity, faction restrictions, rank/title meanings, and contextual effects are not thereby implemented. [AToW lines 4055–6710](../atow-transcripts/atimeofwar.md).
- School base costs, global 30 XP per field skill, maximum three fields, and basic/advanced/special progression have representations. Do not infer correct rebates or individual school curricula from that. [AToW lines 2403–2439](../atow-transcripts/atimeofwar.md).
- Affiliation-change Stage 1 full replacement and Stage 2 half/half awards are represented. [AToW lines 436–453](../atow-transcripts/atimeofwar.md).
- Opposed-trait resolution, learning-trait XP changes, Language 4+ removal of Illiterate, and wrap-up optimization already have application code/tests. They are **not missing simply because they are outside the JSON**. See [experience](./src/app/rules-engine/experience.ts), [XP](./src/app/rules-engine/xp.ts), [XP regression tests](./src/app/rules-engine/xp-rules.spec.ts).

## 2. Source problems: resolve before disputed data entry

| ID | Evidence | Disposition |
| --- | --- | --- |
| S01 | [Age of War lines 1–4](../atow-transcripts/eradigestageofwar.md) identify the file as **A Time of War**, listing core/Companion pages. The body repeats core chargen/trait/skill material, including a Lyran Alliance section absent from the other core transcript. | Wrong/mixed source identity. Do not credit it as an independently verified Age of War rules source. Obtain/correct the actual era excerpt before certifying early-era dates/packages. |
| S02 | [Core life-event notes, lines 386–388](../atow-transcripts/atimeofwar.md) limit extreme outcomes to one stat and near-extreme outcomes to two. JSON instead restricts half/third of XP to attributes/traits, and cites Companion p.77, not included in the stated excerpt page list. | Confirm intended printing/variant. Relative to supplied table, current restrictions differ; no silent rewrite. |
| S03 | [3145 lines 1260–1262](../atow-transcripts/erareport3145.md) modifies Stage 2 Mercenary Brat with EDG -25; [Dark Age lines 309–313](../atow-transcripts/eradigestdarkage.md) says Reputation -25. | Preserve distinct source/era rules or resolve transcription; not interchangeable. |
| S04 | [3145 lines 1300–1306](../atow-transcripts/erareport3145.md) makes Tour of Duty five years through 3132, returning to three in 3133. [Dark Age lines 353–359](../atow-transcripts/eradigestdarkage.md) returns to three in 3132. | Boundary disagreement; current data follows the latter date without a source profile. |
| S05 | [3145 lines 1279–1283](../atow-transcripts/erareport3145.md) says Cloister cost “-100 XP”; [Dark Age lines 329–333](../atow-transcripts/eradigestdarkage.md) explicitly says reduce cost by 100 XP. | Likely modifier vs absolute-cost ambiguity. Preserve original wording and resolve; do not assume a negative-cost module. |
| S06 | [Dark Age lines 23, 61, 142–158](../atow-transcripts/eradigestdarkage.md) uses both general 40+ guidance and specific 50+ affiliation rules; Combine entry cites “Field Manual: 3058”. | Use specific rules provisionally, flag bibliography/transcription; do not derive one universal campaign-year cutoff. |
| S07 | [Golden Century lines 25–27](../atow-transcripts/eradigestgoldencentury.md) refers to a Golden Century Phenotypes Table not present in that file and overlaps at 2900; other unclear text includes Fire Mandrill's joined Natural Aptitude/Sixth Sense options and Hell's Horses' copied hatred note. | Missing/ambiguous expected values. Recover table and resolve boundaries/options before implementation. |
| S08 | [Core lines 2316, 3587, 3758](../atow-transcripts/atimeofwar.md): “END” is not one of eight attributes; Scientist Caste Service and To Serve and Protect use ambiguous “or choose one” wording. | Do not silently normalize END or assume both trait-choice groups are mandatory. |
| S09 | [Core 2364](../atow-transcripts/atimeofwar.md) restricts advanced ProtoMech training to Blood Spirit; [Dark Age 206](../atow-transcripts/eradigestdarkage.md) restricts ProtoMech use to Hell's Horses and Snow Raven, and [3145 712–716](../atow-transcripts/erareport3145.md) describes restrictions under Inner Sphere Clans. | Corrected: do not apply the Inner Sphere use restriction to Blood Spirit's advanced training choice. |
| S10 | [Core phenotype table](../atow-transcripts/atimeofwar.md) calls the Aerospace aptitude Clan Fighter Pilot; its field table names Clan Aerospace Warrior. The [2014 online core printing](https://www.yumpu.com/en/document/view/26414291/battletech-rpg-a-time-of-war/124) also calls the aptitude Clan Fighter Pilot. The publisher's [errata v4.0](https://battletech.com/wp-content/uploads/sites/6/2025/06/92_A-Time-of-War-2024-11-17-v4.0.pdf) does not name either field. Older MechWarrior rules use Clan Fighter Pilot as a field, but concern a different rules edition and do not establish the A Time of War mapping. | Unresolved: preserve the source label; do not link the field or apply its TN effect without an authoritative clarification or verified later printing. |
| S11 | [3145 711](../atow-transcripts/erareport3145.md) restricts Aerospace-Naval to Snow Raven; [Dark Age 212–217](../atow-transcripts/eradigestdarkage.md) allows a conditional Sea Fox exception. | Preserve both source wordings; no Sea Fox Aerospace-Naval option is implemented until source precedence is established. |
| S12 | [Official A Time of War errata v4.0, p. 2](https://battletech.com/wp-content/uploads/sites/6/2025/06/92_A-Time-of-War-2024-11-17-v4.0.pdf) changes Tech Empathy and Gremlins Technician XP modifiers to apply **after character creation**. | Corrected creation-time thresholds; regression tests cover both traits, Fast/Slow Learner, Illiterate, requirements and wrap-up. Post-creation advancement is not modeled. |

## 3. Existing affiliations: corrections supported by the model

Target: [affiliations.json](./src/rules/affiliations.json), with generated schema refresh after identity changes. Values below are **observed JSON → supplied source**, not applied edits.

| ID | Record / finding | Source | Class |
| --- | --- | --- | --- |
| A01 | `capellan-confideration` and label “Confideration” are misspelled. A historical `chesterson-commonality` coexists with correctly spelled later `chesterton-commonality`. Renaming IDs needs save/reference migration, not just label edits. | [AToW 455; 2750 84](../atow-transcripts/erareport2750.md) | Label now; ID migration application work |
| A02 | Capellan primary packages now start in 3048 and 3053, respectively; boundary tests cover 3048, 3052, 3053 and 3062. Subaffiliation transitions remain to audit. | [3052 182, 278–297](../atow-transcripts/erareport3052.md); [3062 318–349](../atow-transcripts/erareport3062.md) | Primary corrected; subaffiliations open |
| A03 | Capellan Dark Age campaigns use the 3145 package under age 50 and the 3085 package at 50 or older. Chesterton and Tikonov are excluded before 3135 for the younger profile. | [3145 114–133](../atow-transcripts/erareport3145.md); [Dark Age 142–146](../atow-transcripts/eradigestdarkage.md) | Corrected for supplied Dark Age context |
| A04 | Core Capellan Commonality now gives Protocol/FedSuns +5. | [AToW 478–484](../atow-transcripts/atimeofwar.md) | Corrected |
| A05 | Core Liao now gives INT +50. Language options still contain literal `TODO` and lack the resolved Lyran language set. | [AToW 486–492](../atow-transcripts/atimeofwar.md) | Attribute corrected; languages open |
| A06 | Victoria is available from 3048 with the early-invasion package; boundary and award tests cover 3047–3062. | [3052 329–335](../atow-transcripts/erareport3052.md) | Corrected |
| A07 | St. Ives costs 125 in the early invasion and 150 in the late invasion; available through 3062, removed in 3063 at year resolution. FedSuns/Lyran module access remains unsupported. | [3052 280, 321–350](../atow-transcripts/erareport3052.md); [3062 332, 377–411](../atow-transcripts/erareport3062.md) | Cost and boundary corrected; access rules open |
| A08 | Core Azami Japanese, Dieron Xenophobia, and Pesht awards corrected and covered by source regression tests. | [AToW 555–592](../atow-transcripts/atimeofwar.md) | Corrected |
| A09 | Combine uses core primary and Pesht packages from 3048; Pesht substitutes hatred of the Lyran Commonwealth through 3051 and the Federated Commonwealth in 3053–3061. Tests cover the stated boundaries. | [3052 354–389](../atow-transcripts/erareport3052.md); [3062 415–450](../atow-transcripts/erareport3062.md) | Corrected for source era ranges; intervening years remain unverified |
| A10 | Combine language IDs include `Swedenese`/`Swedish`; supplied core says “Swedese”, 2750 uses Swedish/Swedanese. The 3145 Swedish option and fake literal Nova Cat language were replaced with a real, free language choice; its Nova Cat-only restriction cannot be enforced without a source-backed language list. | [AToW 543](../atow-transcripts/atimeofwar.md); [2750 145, 185, 193](../atow-transcripts/erareport2750.md); [3145 219–221](../atow-transcripts/erareport3145.md) | Partial; language normalization and restricted choice open |
| A11 | Rasalhague's 2750 Xenophobia and House Kurita spelling corrected. It remains selectable in 3076/3145; later lists omit it, but the removal date requires confirmation. | [2750 188–194](../atow-transcripts/erareport2750.md); [AToW 553–592](../atow-transcripts/atimeofwar.md) | Partial; removal date unverified |
| A12 | Core FedSuns primary package is restored from 3076. The 2750 INT prerequisite still names Protocol/Strategy while that era awards Strategy/Tactics; dates before 3076 require source review. | [AToW 606–663](../atow-transcripts/atimeofwar.md); [2750 202–258](../atow-transcripts/erareport2750.md) | Partial; 2750 prerequisite and intervening dates open |
| A13 | Core FedSuns subregion packages are restored from 3076. Earlier transitions remain to verify. | [AToW 626–655](../atow-transcripts/atimeofwar.md) | Core corrected; earlier dates open |
| A14 | Periphery March starts in 3080 with the core Outback package. | [FM3085 2046–2056](../atow-transcripts/fieldmanual3085.md) | Corrected |
| A15 | Early/late Federated Commonwealth overlays missing from FedSuns: Pro-Davion -25/-50, Lyran language +10, Protocol/Lyran +15; Sarna March and Tamar Pact absent. Lyran parent also missing altogether. | [3052 393–443](../atow-transcripts/erareport3052.md); [3062 454–495](../atow-transcripts/erareport3062.md) | Addition / now for flattened parent variants; entitlement rules separately |
| A16 | `TODO` languages appear in multiple subaffiliations. Open-string schema accepts them. These are incomplete content, not verified choices. Best Guess citations also explicitly acknowledge unsourced historical extrapolation. | [JSON](./src/rules/affiliations.json), search `TODO` and `book:best-guess` | Correction / now when evidence exists; otherwise unresolved |
| A17 | Primary bindings `Capellan`, `Combine`, `FedSuns` are reused for **Language/Affiliation** awards, producing cultural names rather than a permitted language; same binding serves Protocol/Streetwise. | [AToW 198–206](../atow-transcripts/atimeofwar.md); [binding merger](./src/app/chargen/stages/affiliation.ts) | Separate existing binding IDs/data plus language-choice context; application review |
| A18 | 3145 Sian awards WIL +75 in JSON, but source specifies INT +75. Its language choice also lacks the Canopian alternatives allowed by the source. | [3145 161–167](../atow-transcripts/erareport3145.md) | Correction / now after resolving language lists |

Additional core subaffiliation packages resembling the source (e.g. St. Ives, Sian, Victoria, Benjamin, New Samarkand) must still have complete language/identity and effective-date checks. Their presence is not a blanket pass.

## 4. Existing modules: data corrections and incomplete packages

Target: [modules.json](./src/rules/modules.json). Unless noted, source is [AToW transcript](../atow-transcripts/atimeofwar.md), and discrepancies describe the core-era resolved package.

| ID | Record | Observed mismatch / missing content | Source lines | Class |
| --- | --- | --- | --- | --- |
| M01 | Fugitives, Stage 1 | Added Fit to the +100 trait choice. | 1726 | Corrected |
| M02 | Slave, Stage 1 | Added Illiterate -90, Patient +100, Reputation -100; corrected Stealth to +15. | 1779–1781 | Corrected |
| M03 | Street, Stage 1 | Added Running +10. | 1805 | Corrected |
| M04 | War Orphan | Corrected Traumatic Memories to -100. | 1862 | Corrected |
| M05 | White Collar | Corrected Wealth to +100 and Protocol to +5; removed extra Technician choice. | 1888–1890 | Corrected |
| M06 | Adolescent Warfare | Corrected Survival to +25. Dark Age origin restrictions remain missing. | 1927; [Dark Age 298–307](../atow-transcripts/eradigestdarkage.md) | Core award corrected; contextual rules open |
| M07 | High School | Corrected Streetwise to +20 and the Illiterate exclusion. | 2129–2138 | Corrected |
| M08 | Mercenary Brat, Stage 2 | Added second Language +20; corrected MedTech to +10 and Streetwise to +50. The 2750 cost 550/EDG -50 and Dark Age cost 575/modifier variants remain absent. | 2160–2162; [2750 634–641](../atow-transcripts/erareport2750.md); S03 | Core awards corrected; era variants open |
| M09 | Street, Stage 2 | Added WIL +10 and removed extra Scrounge. | 2265–2267 | Corrected |
| M10 | Born Mercenary Brat | Core years before 3132 retain Dark Age cost 245, EDG 4+, Reputation -75. Core cost 270, no EDG prerequisite, Reputation -50. Dark Age rule is applied outside its era. 2750 branch has its own replacement. | 1666–1680; [2750 606–614](../atow-transcripts/erareport2750.md); [3145 1241–1249](../atow-transcripts/erareport3145.md) | Correction / now for era data; campaign context later |
| M11 | Agitator | Added Toughness +80 in both available timeline states. | 2937 | Corrected |
| M12 | Explorer | Corrected Martial Arts to +25, added Melee Weapons +30 and the Clan Scientist prerequisite alternative. Scientist Caste remains a planned tag until caste selection grants it. | 3303–3317 | Awards and predicate corrected; caste dependency open |
| M13 | Covert Operations | Corrected cost and Survival, Capellan Interrogation and Combine Training in both timeline states; added Federated Suns package. ComStar/WoB/Terran, FWL, FRR, Lyran, Periphery and optional Independent packages remain absent. The 150 XP field-restricted award remains approximated by a general pool. | 3172–3268 | Partial; remaining affiliations, optional selection and field restrictions open |
| M14 | Covert Operations | `Not(Combat Paralysis <= 0)` rejected absence and every legal negative level. Corrected to require level 0 in both timeline versions; regression coverage added. | 3181 | Corrected |
| M15 | Guerilla Insurgent | General conditional package present; FRR-specific package missing (Bloodmark -35, Combat Sense +40, Lost Limb -50, Prosthetic +50, and listed six skill awards). | 3370–3382 | Addition / now; FRR origin dependency |
| M16 | Organized Crime | Replaced the incorrect skill list and flexible pool, added the Clan Dark Caste prerequisite and excluded Clan attribute/trait awards. Career and Language are separately selected; the source requires both to match the syndicate, which the current model does not enforce. | 3484–3506 | Partial; linked syndicate identity and Clan availability dependencies open |
| M17 | Cloister Training | The current 3101 `Set.Experience` already preserves the complete preceding award and adds Reputation -100. Regression coverage now guards the full resolved array. | [3145 1279–1283](../atow-transcripts/erareport3145.md); [Dark Age 329–333](../atow-transcripts/eradigestdarkage.md) | Award verified; source cost ambiguity S05 remains |
| M18 | Tour of Duty | 3132/3133 duration disagreement S04. Skill picks approximate “up to N existing military skills” with exactly N generic skills. | 3690–3740 | Boundary clarification; model/application work |
| M19 | Freeborn / Trueborn Sibko | Named branches resolve field awards from shared definitions; new selections return rebates to the pool while old saves retain their flexible allocations. Both require an immediately following Stage 4. The printed core Freeborn note does not specify an additional Clan-affiliated-module restriction. Historical field prerequisites, caste tags, Steel Viper age adjustment, and optional Aerospace naval schooling remain incomplete. | 2044–2117; 2277–2377 | Model/application work; not absent modules |
| M20 | Civilian Job, Merchant, Cloister, Covert, Washout, postgraduate, Solaris, Tour, police service | Many source awards are constrained to a character's specific fields/career skills. Existing generic `Pick`/`Set` approximations lose “from these fields”, “already possesses”, “up to”, field-level and branch semantics. | 2962, 3016, 3082, 3189, 3417–3440, 3531, 3614, 3644, 3712–3728, 3759 | Model/application work; do not claim generic XP is equivalent |
| M21 | Repeated Stage 4 | Core repeat handling exists; Ne'er-Do-Well already conditions its flexible pool on not previously holding the module. Solaris repeats still need their extra In For Life awards; those would be discarded by current fixed-trait repeat filtering. Shared helper narrows flexible pools to skills, although source says flexible awards repeat separately from fixed attributes/traits. No-repeat restrictions can use existing `Not` module-tag prerequisites. | 2915, 3058, 3092, 3475, 3535, 3568, 3624, 3654 | Reuse existing conditions/no-repeat prerequisites; application work for repeat-specific fixed awards/flexible behavior |
| M22 | Negative-trait exclusions | Corrected signed-level tests for Illiterate, TDS, Combat Paralysis and ProtoMech exclusions in modules and fields. ComStar service permits the minimum listed level rather than treating the rule as a total prohibition. Partial XP below an attained level remains allowed. | 2130, 2207, 2233, 2288, 3131, 3550, 3776 | Corrected; see negative-trait prerequisite tests |

Other direct numeric awards were sampled, not exhaustively certified. In particular, multi-branch Clan Watch/Washout, Merchant, Scientist Caste Service, ComStar service, Dark Caste, Solaris and DOME require full branch-by-branch expected-award fixtures before being marked verified.

## 5. Schools and fields

Targets: [schools.json](./src/rules/schools.json), [fields.json](./src/rules/fields.json). Source: [AToW](../atow-transcripts/atimeofwar.md).

| ID | Item | Observed JSON → supplied rule | Lines | Class |
| --- | --- | --- | --- | --- |
| E01 | Police Academy | Missing Rank +100. Driving is fixed Ground instead of Any. | 2628–2629 | Corrected; source regression tests added |
| E02 | Military Academy | Missing Interest/Military History +15; Protocol +20 → +15; Swimming +10 → +15. | 2703 | Corrected; source regression tests added |
| E03 | Military Enlistment | Swimming +10 → +20; advanced duration 1 → 1.5 years; special duration 2 → 1 year; missing Detective special field. | 2735, 2748–2749 | Corrected; source regression tests added |
| E04 | Family Training | Advanced duration 1 → 1.5 years; special list incorrectly includes Special Forces and omits Pilot/Battle Armor. Driving fixed Ground rather than Any. | 2769, 2782–2783 | Corrected; source regression tests added |
| E05 | Family Training, Dark Age | No Republic prohibition or other-character Connections 2+, or Connections 1+ plus Military School prerequisite; no 3133–3135 Republic Splinter exception. | [3145 1269–1275](../atow-transcripts/erareport3145.md); [Dark Age 320–325](../atow-transcripts/eradigestdarkage.md) | Date/context rules; ordinary prerequisite components supported |
| E06 | University | Conditional extra awards already encoded. Citation note says “not currently applied”, now stale/misleading. | 2540; JSON citation notes | Corrected; source regression tests added |
| E07 | Solaris Internship | Streetwise/Any forced to Solaris. Internship tag actually granted differs from planned `school:solaris-stable-internship` used by later modules. | 2587, 3605, 3636 | Corrected; source regression tests added |
| E08 | Analysis field | JSON adds Communications and Cryptography, omits Investigation. Source six skills vs JSON seven. | 2864 | Corrected; source regression tests added |
| E09 | Covert Operations field | Extra Strategy; Protocol/Any and Streetwise/Any forced to Affiliation. | 2865 | Corrected; source regression tests added |
| E10 | Intelligence field | Extra Investigation. | 2867 | Corrected; source regression tests added |
| E11 | Basic Training (Naval) | Missing RFL 3+ prerequisite; TDS sign problem M22 is corrected. | 2876 | Corrected; source regression tests added |
| E12 | Cavalry | Gunnery/Any Vehicle narrowed to Ground; Tactics/Land or Sea narrowed to Land. Notes admit removed Sea option. | 2877 | Corrected; source regression tests added |
| E13 | Combat aircraft pilot | Added Tactics/Land. Both Aircraft and VTOL choices remain: the source treats VTOL as an Air Vehicle, while the catalog separates their identities. | 2885; Piloting 8154–8190 | Award corrected; catalog identity reconciliation open |
| E14 | Battle Armor pilot | Extra Tactics/Land. | 2886 | Corrected; source regression tests added |
| E15 | Combat aerospace pilot | Added TDS exclusion not in supplied field; check global TDS rules before treating as unjustified. | 2884; [TDS 6425–6441](../atow-transcripts/atimeofwar.md) | Source/context review |
| E16 | Officer Training | Source Rank **O1+**, JSON generic Rank level 1. These are not equivalent without a rank-grade mapping. | 2883, 2797, 2821 | Model/application work |
| E17 | Clan fields | Core Clan field definitions and Sibko field identities are entered; Sibko awards use the shared definitions. Historical field prerequisites need integration, and the ProtoMech EI implant subtype is not modeled. | 2897–2902 | Partial; integration later |
| E18 | Rebates | Stage 3 returns 6 XP per completed field skill to the wrap-up pool. New Sibko selections return their branch-specific rebates to the pool; legacy saves keep their previous flexible allocations without receiving rebates again. | 2429–2431, 3956, 2062–2097, 2296–2339 | Stage 3 and Sibko rebate accounting implemented |

All other field rows remain **present, not fully verified**. Technician/medical/security aliases and field prerequisites must be compared semantically, not only by skill count.

## 6. Missing content and schema/application gaps

### Additions that can begin with existing shapes

F01 partial: core Invading/Homeworld parents, seven Invading Clan subaffiliations and Blood Spirit, Star Adder and Steel Viper have been entered from 3076. The 3053–3062 Blood Spirit package is separately represented, with 3063–3075 intentionally unmodeled; this is not a claim of historical unavailability. Shared civilian/warrior caste sets are reused with Nova Cat District. Nova Cat's core choice has the Dark Age campaign restriction requiring Combine affiliation. Core packages otherwise carry forward provisionally; later transitions and restrictions remain unverified and incomplete. Core says warrior castes are unavailable after 3075 while 3145 supplies warrior/sub-caste options; later-era integration remains open. These entries do not resolve S09.

F01 Dark Age progress: Inner Sphere Clan campaigns use the 3145 snapshot below age 35 and the FM:3085 snapshot at age 35+. Hell's Horses has the 3081 hatred replacement, the complete 3145 XP package and the restricted advanced Elemental caste; Sea Fox and Wolf have their 3145 XP packages. Wolf's two-pick group uses a single language option restricted to German or Swedish. The 175-XP Republic-enclave warrior cost and Sea Fox's rank-dependent traits remain unmodeled. Ghost Bear and Snow Raven stop appearing under this parent after 3080 per FM:3085; their successor affiliations remain to implement. Jade Falcon is intentionally absent in the younger 3145 snapshot, not treated as historically absent: the source names an unrecognized `Attrition/RFL`. The 3145 Ghost Bear and Nova Cat entries conflict with their host-affiliation rules and appear copied; no substitution is guessed.

F01 late-invasion progress: Burrock's ER:3062 package is selectable in 3053–3059 with shared castes; 3060 removal is source-backed. Earlier dates remain unmodeled, not a claim of historical unavailability.

F01 Ice Hellion: the core 3076 package and shared civilian castes are selectable; earlier years are unmodeled and later carry-forward is provisional, not an assertion of historical availability.

F01 Cloud Cobra: the core 3076 package and shared civilian castes are selectable. Interest is free-entry and does not enforce Theology; the final skill choice does not enforce a different skill. Earlier years are unmodeled and later carry-forward is provisional.

F01 Coyote: the core 3076 package and shared civilian castes are selectable, including the Technician aptitude subtype choice. Earlier years are unmodeled and later carry-forward is provisional.

F01 Goliath Scorpion: the core 3076 package and shared civilian castes are selectable. Russian and warrior-only Battle Language are subaffiliation language options, and Gunnery/Interest aptitude subtypes are selectable. Earlier years are unmodeled and later carry-forward is provisional.

F01 Fire Mandrill: the core 3076 package and shared civilian castes are selectable. Its +20 language award and subaffiliation secondary-language options use the listed six languages. The two other-attribute picks do not enforce distinct selections. Earlier years are unmodeled and later carry-forward is provisional.

Star Adder's distinct ER:3062 package is selectable in 3053–3062; 3063–3075 is unmodeled and the core package resumes in 3076. This gap does not assert historical unavailability.

Ghost Bear's distinct ER:3062 package is selectable in 3053–3062 with shared castes; 3063–3075 remains unmodeled, and the 3076 core option ends after 3080 pending Dominion implementation.

F01 phenotype restriction: a Ghost Bear birth affiliation excludes the Aerospace phenotype; Normal Human freeborn origins remain eligible. Future Ghost Bear successor affiliations must grant `affiliation:clan-ghost-bear` for this check.

| ID | Missing work | Existing capability / qualification |
| --- | --- | --- |
| N01 | Remaining core affiliations/subaffiliations: FWL; FRR; Major/Minor/Deep Periphery; Invading/Homeworld Clans; Terran; Independent; ComStar/WoB. Lyran appears in the mislabeled Age file, not the other supplied core excerpt. | Ordinary timelines, costs, XP choices, tags and prerequisites fit. Full lists are in the [inventory](./RULES-AUDIT-INVENTORY.md). Do not omit their special notes. |
| N02 | 2750: FWL/Stewart; Lyran provinces; Terran Hegemony/Hegemony Citizen, Belter, Lunar, Terraformer; Rim Worlds/Apollo, Erdvynn, Finmark, Timbuktu; era Periphery packages. | Flat packages fit. DOME is **already present**, not a missing module; its placeholder field-level predicates are not implemented. [2750](../atow-transcripts/erareport2750.md). |
| N03 | Golden Century Homeworld base and Clan subpackages, including Burrock, Mongoose, Smoke Jaguar, Sea Fox and other named Clans. | Most flat XP packages fit. Castes, trueborn restrictions, early phenotypes and mandatory transitions do not become complete by entering affiliations. [Golden Century](../atow-transcripts/eradigestgoldencentury.md). |
| N04 | 3052/3062: Federated Commonwealth parent-state overlays, early Periphery states, full Clan era packages, FRR variants, ComStar/WoB, Second Star League. | Explicit flattened variants can fit. “Birth affiliation plus order membership” and cross-parent access need separate design. [3052](../atow-transcripts/erareport3052.md), [3062](../atow-transcripts/erareport3062.md). |
| N05 | 3085: Former League successor states; Lyran; Inner Sphere Clans; Ghost Bear Dominion; Raven Alliance; Filtvelt/Lothian; Terran/ComStar; Republic First Generation. | Most base/subpackages fit; hybrid ancestry/caste and citizenship exchanges need additional mechanics. [FM3085](../atow-transcripts/fieldmanual3085.md). |
| N06 | 3145: Republic/Core, Terran System, Outer Prefecture; reformed/former League; Lyran; Inner Sphere Clans/Sea Fox; Rasalhague Dominion; Raven Alliance; Calderon/Filtvelt/Fronc; expanded Minor Periphery. | Base packages fit. Region-dependent substitutions and formation/removal dates need evidence and boundary fixtures. [3145](../atow-transcripts/erareport3145.md). |
| N07 | Dark Age: Republic splinters Bannson's Raiders, Dragon's Fury, Highlanders, Spirit Cats, Steel Wolves, Stormhammers, Swordsworn, Other Splinters; +50 overlay and 3133+ availability. | Fixed overlay awards fit if flattened into selectable alternatives; “Outer Prefecture **plus** splinter” and restricted field picks need model/UI work. Swordsworn Introvert is explicitly inferred in transcript; do not promote inference to rule. [Dark Age 59–138](../atow-transcripts/eradigestdarkage.md). |
| N08 | Dark Age book registration; source-backed missing options/conditional awards; six Clan fields; planned-tag implications for real, implemented fields. | Existing data/schema generation supports this. A planned tag must not be cleared until something actually grants its meaning. |

### Future work: cannot be completed faithfully by entering ordinary JSON records

| ID | Mechanic / gap | Reason and suggested boundary |
| --- | --- | --- |
| F01 | Clan caste/sub-caste packages | Nova Cat's caste choices imply caste categories used by caste-only module prerequisites; actual military field requirements remain separate. Freeborn phenotype exemption and Nova Cat advanced/naval caste exclusions are covered. ProtoMech Sibko options and Pilot Training use ordinary conditional prerequisites checking `era:dark-age` against the campaign year. TankWarrior, other Clan affiliations and phenotype/sub-caste integrations remain open: the supplied sources differ on whether its 3106 boundary is birth or campaign year, and field aptitude replacement is unsupported. Mystic's `rule:gm-permission` tag is informational; its source modifiers are additional and the underlying caste definition is absent. [AToW 1251–1333](../atow-transcripts/atimeofwar.md); [3145 270–300, 709–743](../atow-transcripts/erareport3145.md); [Dark Age 198–228](../atow-transcripts/eradigestdarkage.md). |
| F02 | Field grants outside schooling; field skill pools | Sibko modules now reference field definitions for fixed awards, but minimum field skill levels, dynamic known-field skill selectors, and general field-linked rebates remain unmodeled. Reuse existing field definitions. M19–20. |
| F03 | Repetition and sequence | `NextStage` now enforces an immediately following Stage 4 after Sibko, including when no eligible stage fits. Immediately prior Sibko prerequisites and special repeat awards still need sequence-aware handling. **No-repeat itself needs no new schema:** reuse `Not` module-tag prerequisites. [AToW 2054, 2117, 3006, 3058–3061](../atow-transcripts/atimeofwar.md). |
| F04 | Flexible XP group constraints | Per-option Limit does not encode “max 80 total to traits” across different traits, “up to four skills from University's fields”, noncombat/nonmilitary only, or a single-field grouping. **Spacer Family's minimum 100 to skills is already represented by two pools (100 skill-only +75 general)**; reuse this decomposition where equivalent, not a new mechanism for every restriction. [AToW 2221, 2249, 3531, 3686](../atow-transcripts/atimeofwar.md). |
| F05 | Birth vs module vs campaign context | Campaign profiles cover Capellan and Federated Suns age 49/50, and the younger Combine package with campaign-dated Dieron and Nova Cat availability. The Combine 50+ branch remains unresolved because the cited FM:3058 conflicts with the surrounding FM:3085 reference and the FM:3058 material is not supplied; current fallback is choice-year rules. Nova Cat caste and language restrictions and Rasalhague removal remain open. Golden Century birth rules and training-year field access also need integration. [Dark Age 140–160](../atow-transcripts/eradigestdarkage.md); [Golden Century 17–29](../atow-transcripts/eradigestgoldencentury.md). |
| F06 | Golden Century phenotype effects | Historical attribute modifiers/maxima can use existing phenotype timelines once missing table recovered. Pre-2860 Reputation +100/CHA -50 and phenotype-linked grants need award support; 2900–2950 CHA modifier/max needs data, not a new phenotype engine. Source restrictions still require Clan/caste coverage. |
| F07 | Phenotype bonus traits and Field Aptitude | Canonical experience resolution grants fixed-level bonus traits and excludes their XP from the ledger total; an Aerospace opposed-trait regression exists. Standard bonuses apply from birth year 2951; earlier Clan bonuses are flagged unverified rather than guessed. Stage prerequisite paths and wrap-up edge cases still need review. Elemental and MechWarrior TN modifiers match field skill instances and appear in the character summary; fields start at the 3076 core snapshot. Choice-based field skills remain unknown without resolved choices, and Aerospace field identity S10 remains unresolved. [AToW 5094–5112](../atow-transcripts/atimeofwar.md); [Golden Century 19–29](../atow-transcripts/eradigestgoldencentury.md). |
| F08 | Trait identities, subtypes, restrictions, ranks/titles | Many multiple traits lack identity parameters; Implant/Prosthetic loses subtype/EI identity; Natural Aptitude targets skill ID without a subskill instance. Rank TP is not a faction rank grade; Title/Bloodname meanings vary by faction. Generic levels do not encode these tables/effects. [AToW 4008–4039, 4885–4976, 5267–6411](../atow-transcripts/atimeofwar.md). |
| F09 | Character-wide triggered era effects | FM3085 anti-Blakist trait without changing XP totals; Republic vehicle-to-Citizenship/Property exchange; League bionics/Nobility reputation penalties triggered by later choices. Affiliation awards evaluated in a stage cannot automatically enforce all later-character effects. [FM3085 2747–2765](../atow-transcripts/fieldmanual3085.md); [3145 462–464, 529](../atow-transcripts/erareport3145.md). |
| F10 | Life-event allocation variants, points-only | Current outcome shape lacks max-one/max-two target restriction and points-only percentage results. “Great House or Inner Sphere Clan” is approximated with broad Inner Sphere tag, “Minor Periphery” with broad Periphery; will misclassify additional affiliations. Outcome label “Medicore” should be “Mediocre”. [AToW 370–408](../atow-transcripts/atimeofwar.md). |
| F11 | Specialties and new trait purchases | Already deferred in [BACKLOG](./BACKLOG.md); do not create duplicate implementation tracks. Specialty add/remove costs and single-specialty identity not encoded by a free parameter. [AToW 3827–3832, 3895–3905](../atow-transcripts/atimeofwar.md). |
| F12 | Aging; points-only creation; equipment/economy | No corresponding JSON domains in supplied schemas for aging effects, equipment/availability/RATs, currencies, salaries or Wealth-derived assets. These are separate feature areas, not ordinary affiliation omissions. All era sources include economic sections; several contain combat unit tables. [AToW 96–102, 130–142](../atow-transcripts/atimeofwar.md). |
| F13 | Missing source detail | Master Skills List ratings are referenced rather than fully tabulated in supplied core excerpts; actual Age of War evidence and Golden Century phenotype table missing/mislabeled. Skill rating/complexity completeness and all early-era assumptions cannot be certified. |

## 7. Processing plan (no implementation performed)

1. **Establish evidence.** Fix S01 source identity, recover missing tables, decide S02–S08 source variants. Keep raw quoted rule meaning distinct from interpretation; record source, printed page, transcript line, applicable years/context, and confidence per fixture.
2. **Fix existing records first.** For each A/M/E correction, write a source-derived expected fixture that fails against current data. Check the whole resolved package, not only the edited number. Correct data, rerun parser/semantic checks, regenerate schemas only when needed. Start with negative-trait signs, dropped/replaced XP arrays, wrong school/field awards, stale core-era FedSuns and Capellan packages, and literal TODO choices.
3. **Boundary fixtures.** Test immediately before/on/after every affected transition, especially 3048, 3052/3053, 3057, 3062/3063, 3076, 3081/3082, 3101, 3132/3133, 3135, 3143/3144, 3145/3146. Test age 49/50 separately from calendar year. Do not set dates merely from book titles.
4. **Add straightforward missing data.** Process N01–N08 in source order; reuse existing stats, fields, choices, conditions, timelines and binding machinery. Keep additions with unsupported special rules explicitly **partial**, not complete. Add book IDs/citations; regenerate schemas through [rules-schema tool](./tools/rules-schema.mts), not hand edits to generated files.
5. **Implement shared mechanics before duplicating content.** Prioritize F01–F05 and F08: caste/overlay choices, field grants/selectors/rebates, sequence/repeat rules, group XP constraints, trait subtype/rank meaning. Then connect Clan modules, advanced schooling, hybrid affiliations and Dark Age overlays to these mechanisms.
6. **Complete secondary systems.** Resolve life-event variants, phenotype bonus traits/aptitudes, triggered finalization rules; integrate existing specialty/trait backlog. Keep equipment/economy/aging/points-only as separately scoped future work.
7. **Completion gate.** Every source inventory entry has a disposition, every implemented package has independent expected awards/prerequisites/durations/cost, and every unsupported note has a tracked dependency. Schema-valid, present, selectable and source-correct are four separate statuses.

### Required regression scenarios

- Negative traits: absent, partially accumulated, fully attained, opposed/cancelled; validate exclusions rather than only catalog existence.
- Timeline changes: complete expected arrays after `Set`; original awards must survive when source adds a modifier. [Timeline implementation](./src/app/rules-engine/timeline.ts) deliberately replaces properties, not array entries.
- Field choices: skill identity and choice domain, duplicate-subskill handling, full XP, rebate, age and granted tags; generic skill picks must not satisfy restricted field awards.
- Clan origins: phenotype/caste combinations, freeborn exemptions, trueborn paths, grantable military-field tags and subsequent module access.
- Finalization: source trait limits, all subtype identities, faction restrictions, repeat exceptions and save/load preservation.

## 8. Checks run

- `npx vitest run src/app/rules-engine/schema.spec.ts src/app/rules-engine/bundled-data.spec.ts src/app/rules-engine/validate.spec.ts`: **19 tests passed**.
- `npx vitest run src/app/rules-engine`: **107 tests passed across 13 files** (includes the above).
- Existing tests confirm schema freshness/acceptance, references, timeline mechanics, XP behavior, phenotype handling, and structural prerequisite checks. They do **not** establish rulebook correctness. No deliberately failing source-correction tests were committed during a notes-only audit.
- No production build necessary: only audit documents were added. Source transcripts and rules/schema/application files were left unchanged.
