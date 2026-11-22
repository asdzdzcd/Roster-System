# Smart Roster Management System

> Generate a monthly roster, validate it independently, and fix every coverage gap in one click.

A roster tool for an operations team that runs support processes (CS, ACC, NDR, Retention) for D2C brands.
An **OR-Tools CP-SAT solver** generates the month, a separate **pure rules engine** validates it, and every coverage problem becomes an
actionable **conflict** with ranked backups and a before/after preview.

**The solver proposes, the validator verifies, the manager decides.**

**Stack:** FastAPI, SQLAlchemy 2, Pydantic v2, OR-Tools CP-SAT, pytest, React + TypeScript + Vite, Tailwind, TanStack Query.
One deployable: FastAPI serves the built frontend. SQLite locally, PostgreSQL in production.

## Contents

[Highlights](#highlights) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Try the centerpiece](#try-the-centerpiece-in-60-seconds) · [Tests](#run-tests) ·
[Architecture](#architecture) · [Sample data](#sample-data) · [API](#api) · [Configuration](#environment-variables) · [Deploy](#deploy-render-or-railway-managed-postgres) ·
[Assumptions](#assumptions) · [Design decisions](#design-decisions-how-i-think) · [More docs](#more-docs)

## Highlights

* **Deterministic generation.** CP-SAT with a fixed seed: the same input always gives the same roster.
* **Independent validation.** A pure validator (no solver code) checks solver output, manual edits and reassignments with the same rules.
  Red = coverage gap, orange = resource conflict, yellow = preference violation.
* **Conflicts are never stored.** They are recomputed from the roster every time, so they cannot go stale.
* **One path for every change.** Leave, cell edit, reassign and swap all go through propose, validate, diff, preview, commit.
* **Explained gaps.** Every unmet slot has a plain-language cause, and every possible backup has a pass or fail reason.
* **Staffing is data, not code.** The `Assignment(employee, brand, process)` table models single-resource and multi-employee brands alike.
* **Guarded publishing.** Publish is blocked while any coverage gap or resource conflict remains.

Five screens: **Dashboard**, **Configuration**, **Generate Roster**, **Roster** (primary), **Conflict Centre**.

## Screenshots

| Dashboard | Roster (company view) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Roster grid](docs/screenshots/roster.png) |

| Adding leave shows the impact | Ranked backups with a before/after preview |
|---|---|
| ![Leave impact](docs/screenshots/leave-impact.png) | ![Reassign preview](docs/screenshots/reassign-preview.png) |

## Quick start

```bash
# backend (Python 3.11+)
cd backend && pip install -e ".[dev]"
cp ../.env.example ../.env            # optional, defaults work
# frontend (Node 20+)
cd ../frontend && npm install && npm run build      # produces frontend/dist
# serve everything on http://localhost:8000
cd ../backend && uvicorn app.main:app
```

First start creates tables and seeds the sample data (30 employees, 4 pods, 20 brands, November 2026).
For frontend development run `npm run dev` in `frontend/` (proxies `/api` to port 8000) next to `uvicorn app.main:app --reload`.

## Try the centerpiece in 60 seconds

1. **Generate Roster** > pick November 2026 > *Generate roster* (about 5-10 s). Coverage is 100% with zero gaps.
2. Open **Roster** > *Add leave* > Aarav Shah, 20 Nov > *Add and check impact*. Coverage drops to 99.8% with two gaps (Alpha: Customer Support and Abandoned Cart).
3. *Review gaps*. The drawer lists ranked backups: Bhavna Rao and Meera Kulkarni (both standby) pass, Aarav Shah is on leave, and Chirag Nair fails with "Already allocated to Quartz Watches".
4. Choose *Reassign* to preview the change (99.8% to 100%), then *Confirm*.
5. *Validate*, then *Publish*. Publish stays blocked while gaps remain. Use Dashboard > *Reset sample data* to start over.

## Run tests

```bash
cd backend && pytest          # 31 tests, about 30 s (the seeded roster is solved a few times)
```

Covered: the three calendar types and day-specific requirements; sole employee on a Mon-Sat brand (Sunday is rest); sole employee on a 365-day brand with no backup
(shortfall reported, not hidden); same brand with a backup (100%); leave on the only eligible employee (correct reason); multi-employee brand with one person on leave
(per-process coverage); rest rule never violated; determinism; every validator rule on hand-built manual edits; weekly-off swap; and the centerpiece end to end
(100% -> leave -> red gap -> ranked backups -> reassign -> 100%), plus publish gating, manual-edit blocking and the UNRESOLVABLE path.

## Architecture

```
api (routers) -> services (DB orchestration) -> core (pure logic: no DB, no FastAPI)
                                                 calendar   operating days, required headcount
                                                 validator  snapshot -> issues + coverage %   (no solver code)
                                                 solver     CP-SAT model
                                                 explain    plain reason for every unmet slot (deterministic)
                                                 candidates ranked backups with pass/fail reasons
                                                 repair     weekly-off swap
```

* **Conflicts are never stored.** The validator recomputes them from the roster every time, so they cannot go stale.
* **One code path for every change** (leave, cell edit, reassign, swap): build the proposed roster, validate it, diff against the current one, then preview or commit.
* The key table is `Assignment(employee, brand, process)`. A daily cell stores only *employee, date, status, brand*; process coverage is derived by joining with
  `Assignment`, so one duty for a brand covers every process the person holds for that brand.

## Sample data

30 employees (26 agents + 4 pod leads), 4 pods, 20 brands: 16 single-employee brands (6 Mon-Sat, 6 daily except holidays, 4 on 365 days) and 4 multi-employee brands (three people on separate processes;
three people where two share CS with a Thursday minimum of 2, plus NDR; two people on different processes; two cross-trained on the same processes). Five holidays including weekday holidays (11 and 25 Nov)
that 365-day brands must still staff, six leave/comp-off records, ten preferred-off entries, two of which clash (Nova Wellness CS needs both employees on Thursdays) so yellow cells appear.
The seeded November roster generates at 100% coverage with no critical issues. **Centerpiece:** add leave for Aarav Shah (Alpha) on 20 Nov, and the drawer shows two passing backups
(Bhavna Rao and Meera Kulkarni, both standby), plus Chirag Nair failing with "Already allocated to Quartz Watches".

## API

CRUD under `/api`: `employees`, `pods`, `brands`, `processes`, `assignments`, `coverage-requirements`, `holidays`. `POST/DELETE /leaves` (returns impact),
`POST /rosters/generate`, `GET /rosters/{month}`, `PATCH /rosters/{id}/cells` (`?preview=true`), `POST /rosters/{id}/validate`, `POST /rosters/{id}/publish`,
`GET /rosters/{id}/conflicts`, `GET /conflicts/{key}/alternatives?roster_id=`, `POST /conflicts/{key}/resolve`, `GET /dashboard`, `POST /demo/reset`, `GET /health`.
Interactive docs at `/docs`.

## Deploy (Render or Railway, managed Postgres)

The `Dockerfile` builds the frontend, then runs `uvicorn` on `$PORT`.

**Render:** New + Blueprint from this repo (uses `render.yaml`: a Docker web service and a Postgres database with `DATABASE_URL` wired in), or create a Postgres
instance and a Docker web service by hand and set `DATABASE_URL`. Health check path: `/health`.
**Railway:** New project from the repo (Dockerfile is detected), add the PostgreSQL plugin, reference its `DATABASE_URL` in the web service variables.

`postgres://` and `postgresql://` URLs are rewritten to the `psycopg` driver automatically. Tables are created from the models and the sample data is seeded when
the database is empty, so a fresh deploy works with no manual step. `POST /api/demo/reset` (Dashboard > Reset sample data) restores the sample set.
The first request after a free-tier cold start is slower; generating a month takes roughly 5-10 s.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./roster.db` | SQLite locally, Postgres in production |
| `DEFAULT_MONTH` | `2026-11` | Month selected on first load |
| `SOLVER_TIME_LIMIT_S` | `20` | Solver time limit |
| `SOLVER_SEED` | `42` | Fixed seed (same input gives the same roster) |
| `DEFAULT_MIN_REQUIRED` | `1` | Required headcount when a process has no coverage rule |
| `REST_MIN_WEEK_DAYS` | `7` | A Mon-Sun week needs a rest day only if it has this many days in the month |
| `WORKLOAD_LOOKBACK_DAYS` | `7` | Window used for "recent workload" when ranking backups |
| `DEFAULT_MAX_CONSECUTIVE` | `6` | Default max consecutive work days |

Objective weights (`W_GAP`, `W_WORK_REWARD`, `W_PREF`, `W_LEAD_WORK`, `W_BALANCE`) can also be overridden the same way.

## Assumptions

1. **No carry-over.** Each month starts with a consecutive-work count of 0 and no rest credit from the previous month.
2. **Partial weeks.** "One rest day per Mon-Sun week" applies only to weeks with 7 days inside the month (`REST_MIN_WEEK_DAYS`). Nov 2026 starts on a Sunday and ends on a Monday, so those one-day fragments are exempt. The consecutive-days cap always applies.
3. Max consecutive work days is a per-employee field, default 6.
4. **STANDBY is for pod leads only** (the backup pool). A non-lead who is not needed on an operating day gets WEEKLY_OFF; an objective term discourages unnecessary off days.
5. **Leave beats a closed calendar.** Approved leave on a day the brand is closed shows as LEAVE/COMP_OFF. A Sunday that is also a holiday shows HOLIDAY.
6. A process with no coverage rule needs 1 person (`DEFAULT_MIN_REQUIRED`). The seed defines explicit defaults.
7. Weeks start on Monday; weekdays are stored 0 = Mon .. 6 = Sun.
8. **Pod coverage.** A brand "belongs" to every pod that has an employee on it, and each pod lead is trained on all processes of those brands (6-7 per pod). Alpha additionally has two cross-pod leads eligible so the demo shows two passing backups.
9. **Adding leave** to a generated roster overwrites that day's cell (LEAVE/COMP_OFF, source MANUAL) and resets the status to Draft. **Removing leave** turns the cell into WEEKLY_OFF so the validator reports any gap; Regenerate restores a clean plan.
10. **Regenerate discards** manual edits and repairs for that month (the UI asks to confirm). One roster per month, no versions.
11. "Recent workload" = WORK days in the previous 7 days of the month. Ranking: standby, same pod, lowest workload, no preference violation.
12. **Weekly-off swap** only moves a solver-chosen WEEKLY_OFF (never a calendar-off day), within the same Mon-Sun week and month, and only if the validator shows no new critical or resource issue and the gap is closed.
13. **Determinism.** CP-SAT runs 4 workers with `interleave_search` and a deterministic time budget, so the same input gives the same roster (tested). If the 20 s limit is hit without a proven optimum, results can differ between machines.
14. **Infeasible is rare by design.** Coverage is a penalty, so shortage produces "Conflicts found" plus the exact unmet slots; "Infeasible" appears only if hard rules truly contradict or no solution is found in time.
15. **DOUBLE_BOOKING** cannot happen through the UI/DB (one cell per employee-day, one brand per cell). The pure validator still checks it on any snapshot, and it is unit-tested.
16. **Conflict key** is derived (`TYPE:date:brand:process:employee`) because conflicts are not stored. "Keep unresolved" is an acknowledgement; the gap stays open and Publish stays blocked.
17. **Pending decisions** = open coverage gaps that have at least one passing backup. Gaps whose only remedy is a swap are found when you click View alternatives.
18. Editing a LEAVE/COMP_OFF cell in the popover is blocked; use Add leave. HOLIDAY cells follow the holiday calendar.
19. Publishing re-validates and is blocked while any coverage gap or resource conflict remains. Validate moves Draft to Validated only when none remain; any later change returns the roster to Draft.
20. Config deletes cascade to dependent assignments, rules and roster cells; the Configuration screen warns when a roster exists.

## Design decisions (how I think)

**1. How did you model employees, brands, processes, pods, and their relationships?**
Pods have employees and one lead. Brands have processes, and each process carries its own operating calendar (365 days, daily except holidays, or except Sundays and holidays)
and coverage rules (default, by weekday, by date; date beats weekday beats default). The relationship that matters is `Assignment(employee, brand, process)`: a row means the employee
is eligible and allocated for that process. Many employees per process, many processes per employee, and many brands per employee are all just rows, so staffing changes are data, not code.
A roster is one `DailyAssignment` per employee per day (status, optional brand, source). I deliberately do not store one row per process; process coverage is derived from the assignments.

**2. How does your system generate a roster and determine whether it satisfies the required constraints?**
A CP-SAT model has one boolean per (employee, day, brand) for pairs that exist in `Assignment`. Hard rules are constraints (leave, eligibility, closed days, one brand per day, rest rule).
Required coverage is a very expensive shortfall penalty, and preferences are small penalties, so mandatory always beats preferences. Separately, a pure validator (no solver code) judges any roster:
red coverage gaps, orange resource conflicts (working on leave, ineligible, double booking, closed day, rest violation), yellow preference violations. The same validator checks solver output, manual edits and reassignments.

**3. How did you handle the difference between single-resource brands and brands with multiple employees?**
Both use the same rule: an employee on duty for a brand covers every process of that brand they hold. A dedicated employee therefore covers the whole brand, while in a multi-employee brand
coverage is counted per process, so losing the NDR person leaves CS untouched and the gap is reported on NDR only (tested). Shared processes (two people on CS) and day-specific minimums (2 on Thursdays) work through the same counting.

**4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?**
The validator shows a red coverage gap for each process of that brand and date, with the plain cause ("Aarav Shah is on approved leave. Backup available: ..."). The conflict engine lists every eligible employee with a pass/fail reason
and ranks the passing ones (standby first, same pod, lowest recent workload, no preference violation). The manager previews and confirms a reassignment, the validator re-checks, and one duty covers all the brand's processes. If nobody qualifies it proposes a weekly-off swap, and if that fails it marks the gap UNRESOLVABLE with the reason.

**5. How does your system handle conflicting requirements or insufficient staffing?**
It never silently produces an invalid roster. Coverage shortfalls are kept in the output as exact unmet slots, each with a deterministic explanation (only eligible employee on leave, all eligible employees on duty elsewhere, would break the rest rule).
Mandatory rules always beat preferences, and a result is labelled Feasible, Conflicts found, or Infeasible (hard rules contradict). Publish stays blocked until gaps and resource conflicts are resolved.

**6. Which parts did you automate, and which did you leave under human control? Why?**
Automated: roster generation, validation, impact analysis, backup ranking, and swap proposals. Human-controlled: approving leave (anything entered is treated as approved), choosing the backup, confirming risky manual edits,
and publishing. Every action shows a before/after preview first. The solver proposes, the validator verifies, the manager decides, because staffing a client account has people and contractual consequences. There is no LLM in the loop; explanations come from deterministic code so they are always correct.

**7. If the company doubled its team and brand count, what would you change?**
Solve per pod (or per brand cluster) with a coordinating pass for shared backups instead of one global model, add indexes and per-month filtering in queries, move the solve to a background job with progress, and add local repair
(re-solve only the affected week) so a leave does not need a full re-solve. The candidate and swap search is already local to a gap. I would also cache validation results per roster revision.

**8. If you had one more week, what would you improve first?**
Local CP-SAT repair after a change (minimise moves versus the published roster), fairness of weekly offs and weekend work across people, a leave and availability screen with approval, roster versions with an audit trail, and CSV/Excel export.
Those were cut deliberately to keep the scheduling core small and explainable.

## More docs

* [`docs/APPROACH_NOTE.md`](docs/APPROACH_NOTE.md), [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md): the submission notes.
* [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md): a short walkthrough script for the demo.
* Interactive API docs at `/docs` when the server is running.
