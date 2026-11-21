# Demo video script (target 4:30)

Open the deployed URL. Month is November 2026. Keep the cursor slow; narrate what each colour means as it appears.

**0:00 - Intro and Dashboard (0:25)**
"This is a roster tool for a company running support for 20 D2C brands with 30 people. The dashboard shows live counts from the database: employees, brands, pods, leave this month, roster status."

**0:25 - Configuration (0:35)**
Open Employees, edit one person: show pod, preferred weekly off, and the brand/process assignment checkboxes. "Eligibility is just data in one table, so a new brand or employee needs no code." Flash the Processes tab (three calendar types) and Coverage Rules (the Thursday minimum of 2 for Nova Wellness, the date rule for 27 Nov).

**1:00 - Generate (0:30)**
Generate Roster, November 2026, click Generate. "CP-SAT with a fixed seed, so same input gives the same roster." Result: Feasible, 100% coverage, 0 gaps, a few yellow preference violations. Open roster.

**1:30 - Roster views (0:55)**
Company grid: point out green work with brand initials, light-green standby for pod leads, grey weekly off, purple holidays, blue leave. "Sunday for a Mon-Sat brand is a calendar off, not a weekly off the solver chose. Same schedule rules, different calendars." Switch to Brand view on Alpha: process x date matrix, 1/1 everywhere. Point to 11 Nov (Founders Day): Alpha CS still staffed, ACC closed. Switch to Pod and Employee view quickly. Show the yellow cells for the two employees who both prefer Thursday off.

**2:25 - THE CHANGE: centerpiece (1:45)**
1. "Alpha's Customer Support needs coverage 365 days. Aarav is the dedicated employee. Coverage is 100%."
2. Add leave: Aarav Shah, 20 Nov, Leave. The impact panel says coverage dropped and lists two gaps, CS and ACC, only on the 20th.
3. Review gaps: the drawer opens on the roster. Read Brand, Process, Date, Required 1, Scheduled 0, Severity Critical, Cause.
4. Recommended backups: Bhavna Rao and Meera Kulkarni pass (standby), Aarav is on leave, Chirag Nair fails with "Already allocated to Quartz Watches". "Every eligible person is listed with a reason, ranked standby first."
5. Click Reassign: before/after preview, coverage 99.8% to 100%. Confirm. "All hard constraints satisfied. Coverage restored to 100%." Gap 2 (ACC) disappears too: one duty covers every process of the brand.
6. Brief: View alternatives on a gap with no backup would offer a weekly-off swap, or mark it UNRESOLVABLE.

**4:10 - Validation and publishing (0:30)**
Click a normal cell: popover, set someone on leave day to Work: blocked. Take a sole employee off: preview shows coverage falling, requires confirm. Cancel. Publish: blocked while gaps exist. After resolving, Validate then Publish.

**4:40 - Close (0:15)**
"Solver proposes, validator verifies, manager decides. Conflict Centre lists everything by severity. Repo and README have the eight design answers."
