# Backlog

## Add new traits during wrap-up

**Status:** Deferred.

- Provide a catalog-backed picker for traits not already listed, including required parameters.
- Validate trait-specific purchase restrictions, prerequisites, valid levels, maximums, and available EXP.
- Persist purchases and support undo without affecting other trait instances.
- Keep optional negative-trait acquisition separate from optimization and enforce its 10% starting-EXP allowance.


## Skill specialties

**Status:** Deferred; out of scope for the current rules-engine work.

The catalog stores specialties as parameters, but adding and removing them does not charge XP. Specialties also currently distinguish XP-ledger entries rather than remaining attached to the underlying skill/subskill.

### Acceptance criteria

- Adding a specialty costs 20 XP and requires GM approval.
- Removing a specialty costs another 20 XP; it does not refund XP.
- A skill/subskill has at most one specialty at a time.
- Adding, removing, or replacing a specialty preserves the underlying skill/subskill XP and level.
- Specialty transaction costs are accounted for separately from skill advancement XP and are persisted without duplicate charges.

**Rules source:** *A Time of War*, “Purchasing Attributes, Traits, and Skills — Skill Specialties”; rules transcript lines 3819–3824.
