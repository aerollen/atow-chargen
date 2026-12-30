---
name: backlog-grooming
description: Groom BACKLOG.md items or feature requests into scoped, estimated (0-F hex) specifications with sub-tasks, edge cases, and unknowns, and optionally sync them to GitHub Issues, Milestones, and Projects.
---

# Backlog Grooming

Work from the repository root. Never invent unverified requirements or source rules—call them out under **Unknowns**.

## 1. Gather context
- Read `BACKLOG.md` (and `RULES-AUDIT.md` / `RULES-HANDOFF.md` if rules work is involved).
- Check open GitHub issues, SemVer milestones (`v0.0.2`, `v0.1.0`, `v1.0.0`), and Projects (`#1` `ATOW Chargen Roadmap`, `#2` `ATOW Rules Audit`) before proposing or creating new items so duplicates are avoided.

## 2. Estimate on the 0–F hexadecimal scale
Assign every item a `0–F` **Difficulty** (plus sub-task `0–F` difficulty), **Importance**, and **Stewardship** score, each with a brief **Justification**:
- **`0–9` (roughly linear):**
  - **Difficulty:** `0` = free (config tweak / one-liner) → `9` = multi-week bounded effort (benchmark: the multi-week ATOW rules audit is `≤ 9`).
  - **Importance:** `0` = very last bit of gold plating → `9` = core mission / why the project exists.
  - **Stewardship** *(oversight + compute/complexity lift)*: `0` = risk-free for a dumb script → `1–3` = delegable to tools with minimal compute & light review → `4–8` = active human design/review → `9` = small team side project at the lowest compute tier.
- **`A–F` (logarithmic — high bar & mandatory breakdown):**
  - Do **not** pick `A` lightly: `A+` means harder than all prior work on the project (exceeding multi-week `9` efforts), and requires **very strong justification**—including everything that makes it harder than a `9`, at least twice the analysis of most `9`s, and often its own separate project/epic. For **Stewardship**, `A` = needs major project interest, donated compute, or a technique breakthrough justifying its own side project.
  - Any item scoring **`A–F` on any scale** *must* be broken down into sub-tasks, epics, or smaller projects (with each sub-task carrying its own `0–F` estimate).
  - **Difficulty `F`:** never likely to be completed in the lifetime of the project.
  - **Importance `F`:** must be handled literally this very instant or the project will be completely ruined and destroyed in all possible ways.
  - **Stewardship `F`:** worthy of note in world news or top scientific journals.

## 3. Required grooming template
For each item, document:
1. **Difficulty (`0–F`), Importance (`0–F`), & Stewardship (`0–F`)** with justifications (and mandatory breakdown if any score is `A–F`).
2. **Blockers & Dependencies:** Upstream/downstream items and link type (`head-to-tail` / sequential, `soft/parallel`, or `external` blocker such as transcription, licensing, or `1.0.0` freeze).
3. **Scope & Specifications:** Concrete requirements and acceptance criteria.
4. **Sub-tasks:** Actionable breakdown, each with its own `0–F` difficulty sub-estimate and brief spec.
5. **Edge Cases:** Boundary conditions, state-sync risks, and regressions to watch.
6. **Unknowns:** Open design, schema, licensing, or source-evidence questions.
7. **Similar Work & Force Multipliers:** Note related/overlapping backlog items or existing code to reuse, plus any skills, tools, MCPs, or scripts worth running **before**, **during**, or **after** to cut token spend, wall-clock time, or total project cost (remember `AGENTS.md`: ask before installing new tools/dependencies).

Large multi-item grooming outputs belong in an artifact (`backlog-grooming.md`), highlighting only key decisions in chat.

## 4. Syncing to GitHub (only when requested)
- **Issues & Milestones:** Use the GitHub plugin (`gh issue create`, `gh api` for milestones `v0.0.2`, `v0.1.0`, `v1.0.0`).
- **GitHub Projects:** Use standalone `C:\Program Files\GitHub CLI\gh.exe` (elevated on Windows) for `gh project item-add` to Project `1` (`ATOW Chargen Roadmap`) and, for rules/audit items, Project `2` (`ATOW Rules Audit`), since the plugin token lacks `project` scope.
