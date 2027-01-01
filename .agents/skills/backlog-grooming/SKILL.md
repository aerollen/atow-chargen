---
name: backlog-grooming
description: Groom BACKLOG.md items or feature requests into scoped, estimated (0-F hex) specifications with sub-tasks, edge cases, and unknowns, and optionally sync them to GitHub Issues, Milestones, and Projects.
---

# Backlog Grooming

Work from the repository root. Never invent unverified requirements or source rules—call them out under **Unknowns**.

## 1. Gather context
- Read `BACKLOG.md` (and `RULES-AUDIT.md` / `RULES-HANDOFF.md` if rules work is involved).
- Check open GitHub issues, SemVer milestones (`v0.0.2`, `v0.1.0`, `v1.0.0`), and Projects (`#1` `ATOW Chargen Roadmap`, `#2` `ATOW Rules Audit`) before proposing or creating new items so duplicates are avoided.

## 2. Estimate on the 0–F hexadecimal scales
Assign every item a `0–F` **Difficulty** (plus sub-task `0–F` difficulty), **Importance**, and **Stewardship** score, each with a brief **Justification**.

`0–9` is roughly linear; `A–F` is logarithmic. **Do not pick `A–F` lightly**: any `A+` score means harder/heavier than all prior project work, requires **very strong justification** (≥ 2× the analysis of a `9`, explaining why it exceeds `9`, often warranting its own project/epic), and **must** be broken down into sub-tasks/epics.

| Score | Difficulty | Importance | Stewardship |
| --- | --- | --- | --- |
| **`0`** | Free (config tweak / one-liner) | Very last bit of gold plating | Risk-free for a dumb script |
| **`1`** | | | |
| **`2`** | Small, local, clear spec | Minor convenience / polish | Delegable to tools with minimal compute & light review |
| **`3`** | | | |
| **`4`** | | | |
| **`5`** | Medium–large bounded feature | Solid QoL or supporting workflow | Active human design, review, or judgment |
| **`6`** | | | |
| **`7`** | | | |
| **`8`** | Large cross-cutting epic | High-value core pillar | Heavy oversight / multi-part coordination |
| **`9`** | Multi-week bounded effort (benchmark: 3+ week rules audit is `≤ 9`) | Core mission—literally why the project exists | Small team side project at the lowest compute tier |
| **`A`** | Harder than all prior project work; warrants its own project | Urgent existential priority; blocks project survival | Needs major project interest, donated compute, or a technique breakthrough justifying its own side project |
| **`B`** | | | |
| **`C`** | | | |
| **`D`** | Logarithmic moonshot; deep analysis required | Logarithmic existential crisis | Logarithmic leap in research/compute/coordination |
| **`E`** | | | |
| **`F`** | Never likely to be completed in project lifetime | Handle this instant or project is ruined in all ways | Worthy of world news or top scientific journals |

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
