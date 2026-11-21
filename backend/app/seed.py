"""Deterministic, fictional sample data. No randomness: same DB every time.
30 employees (26 agents + 4 pod leads), 4 pods, 20 brands (16 single-employee + 4 multi-employee)."""
from __future__ import annotations

from datetime import date

from sqlalchemy import delete
from sqlalchemy.orm import Session

from . import models as M
from .core.types import CalType as C
from .core.types import LeaveType

PROC = {"CS": "Customer Support", "ACC": "Abandoned Cart", "NDR": "NDR", "RET": "Retention"}
MON_SAT, DAILY, D365 = C.EXCEPT_SUNDAY_AND_HOLIDAYS, C.ALL_EXCEPT_HOLIDAYS, C.ALL_365
SUN, MON, TUE, WED, THU, FRI, SAT = 6, 0, 1, 2, 3, 4, 5

PODS = ["Orion", "Vega", "Lyra", "Sirius"]
LEADS = ["Bhavna Rao", "Chirag Nair", "Meera Kulkarni", "Rohan Das"]          # one per pod, in pod order

# Single-employee brands: (brand, pod index, processes [(code, calendar)], agent name, preferred off weekdays)
SINGLES = [
    ("Alpha",            0, [("CS", D365), ("ACC", DAILY)],                 "Aarav Shah",     [SUN]),
    ("Verde Organics",   0, [("CS", MON_SAT), ("NDR", MON_SAT)],            "Divya Menon",    []),
    ("Orchid Skincare",  0, [("CS", DAILY), ("RET", DAILY)],                "Esha Pillai",    [WED]),
    ("Nimbus Home",      0, [("CS", MON_SAT), ("ACC", MON_SAT), ("NDR", MON_SAT)], "Farhan Qureshi", []),
    ("Bloom Nutrition",  1, [("CS", D365), ("RET", D365)],                  "Gauri Patil",    [SAT]),
    ("Pinecone Toys",    1, [("CS", DAILY), ("ACC", DAILY)],                "Harsh Vora",     [SUN]),
    ("Lumen Lighting",   1, [("CS", MON_SAT), ("NDR", MON_SAT)],            "Isha Banerjee",  []),
    ("Quartz Watches",   1, [("CS", DAILY), ("NDR", DAILY), ("RET", DAILY)], "Jatin Kapoor",  [FRI]),
    ("Cobalt Gadgets",   2, [("CS", D365), ("NDR", D365)],                  "Kavya Reddy",    [SUN]),
    ("Rivet Denim",      2, [("CS", DAILY), ("ACC", DAILY)],                "Laksh Bhatt",    []),
    ("Saffron & Co",     2, [("CS", MON_SAT), ("RET", MON_SAT)],            "Manav Joshi",    []),
    ("Ember Candles",    2, [("CS", MON_SAT), ("ACC", MON_SAT)],            "Nisha Sethi",    []),
    ("Dune Beauty",      3, [("CS", D365), ("ACC", D365), ("RET", D365)],   "Om Prakash",     [MON]),
    ("Sable Footwear",   3, [("CS", DAILY), ("NDR", DAILY)],                "Pooja Chawla",   []),
    ("Terra Pottery",    3, [("CS", DAILY), ("ACC", DAILY)],                "Qasim Ali",      []),
    ("Tidewater Apparel", 3, [("CS", MON_SAT), ("NDR", MON_SAT)],           "Riya Malhotra",  []),
]

# Multi-employee brands: (brand, processes {code: calendar}, [(agent, pod index, [process codes], preferred off)])
MULTI = [
    # (a) 3 employees on separate processes
    ("Mosaic Living", {"CS": D365, "ACC": DAILY, "NDR": MON_SAT},
     [("Sanjay Kulkarni", 0, ["CS"], [TUE]), ("Tanvi Desai", 1, ["ACC"], []), ("Uday Menon", 3, ["NDR"], [])]),
    # (b) 3 employees: two share CS (min 2 on Thursdays), one does NDR
    ("Nova Wellness", {"CS": D365, "NDR": DAILY},
     [("Vikram Rane", 1, ["CS"], [THU]), ("Waseem Khan", 2, ["CS"], [THU]), ("Xena D'Souza", 3, ["NDR"], [])]),
    # (c) 2 employees on different processes
    ("Pulse Fitness", {"CS": MON_SAT, "RET": MON_SAT},
     [("Yash Thakur", 0, ["CS"], []), ("Zoya Fernandes", 2, ["RET"], [])]),
    # (d) 2 employees cross-trained on the same processes
    ("Quill Stationers", {"CS": DAILY, "ACC": DAILY},
     [("Anil Gupta", 1, ["CS", "ACC"], []), ("Bina Iyer", 3, ["CS", "ACC"], [])]),
]

HOLIDAYS = [
    (date(2026, 10, 2), "Gandhi Jayanti"),
    (date(2026, 11, 8), "Festival of Lights"),     # Sunday
    (date(2026, 11, 11), "Founders Day"),          # Wednesday: 365-day brands must still staff it
    (date(2026, 11, 25), "Harvest Day"),           # Wednesday
    (date(2026, 12, 25), "Winter Festival"),
]

# Approved leaves / comp-offs already on file for the sample month.
LEAVES = [
    ("Qasim Ali", date(2026, 11, 16), LeaveType.LEAVE), ("Qasim Ali", date(2026, 11, 17), LeaveType.LEAVE),
    ("Yash Thakur", date(2026, 11, 13), LeaveType.COMP_OFF), ("Laksh Bhatt", date(2026, 11, 5), LeaveType.COMP_OFF),
    ("Farhan Qureshi", date(2026, 11, 18), LeaveType.LEAVE), ("Rohan Das", date(2026, 11, 23), LeaveType.LEAVE),
]

# Extra eligibility (cross-training): Alpha has two cross-pod leads as backups (no extra agent, so Alpha stays a single-employee brand).
EXTRA_ELIGIBILITY = [("Chirag Nair", "Alpha", ["CS", "ACC"]), ("Meera Kulkarni", "Alpha", ["CS", "ACC"])]

# Day-specific rules: Nova CS needs 2 on Thursdays (weekday rule); Mosaic CS needs 2 on 27 Nov (date rule, overrides weekday).
REQUIREMENTS = [("Nova Wellness", "CS", THU, None, 2), ("Mosaic Living", "CS", None, date(2026, 11, 27), 2)]


def seed(s: Session) -> None:
    pods = [M.Pod(name=n) for n in PODS]
    s.add_all(pods)
    s.flush()
    leads = []
    for i, n in enumerate(LEADS):
        e = M.Employee(name=n, pod_id=pods[i].id, is_pod_lead=True, preferred_off_weekdays=[], max_consecutive_work_days=6)
        s.add(e)
        leads.append(e)
    s.flush()
    for p, e in zip(pods, leads):
        p.lead_employee_id = e.id

    emp: dict[str, M.Employee] = {e.name: e for e in leads}
    brand: dict[str, M.Brand] = {}
    proc: dict[tuple[str, str], M.Process] = {}
    pod_brands: dict[int, set[str]] = {i: set() for i in range(4)}
    assigns: set[tuple[str, str, str]] = set()          # (employee, brand, process code)

    def add_brand(name, procs):
        b = M.Brand(name=name)
        s.add(b)
        s.flush()
        brand[name] = b
        for code, cal in procs:
            p = M.Process(brand_id=b.id, name=PROC[code], calendar_type=cal)
            s.add(p)
            s.flush()
            proc[(name, code)] = p
            s.add(M.CoverageRequirement(process_id=p.id, weekday=None, on_date=None, min_required=1))   # default rule

    def add_agent(name, pod_i, prefs):
        e = M.Employee(name=name, pod_id=pods[pod_i].id, preferred_off_weekdays=prefs)
        s.add(e)
        s.flush()
        emp[name] = e

    for bname, pod_i, procs, agent, prefs in SINGLES:
        add_brand(bname, procs)
        add_agent(agent, pod_i, prefs)
        pod_brands[pod_i].add(bname)
        for code, _ in procs:
            assigns.add((agent, bname, code))
    for bname, procs, members in MULTI:
        add_brand(bname, list(procs.items()))
        for agent, pod_i, codes, prefs in members:
            add_agent(agent, pod_i, prefs)
            pod_brands[pod_i].add(bname)
            for code in codes:
                assigns.add((agent, bname, code))
    # Pod leads are cross-trained on every process of every brand their pod touches.
    for i, lead in enumerate(LEADS):
        for bname in pod_brands[i]:
            for (bn, code) in proc:
                if bn == bname:
                    assigns.add((lead, bname, code))
    for who, bname, codes in EXTRA_ELIGIBILITY:
        for code in codes:
            assigns.add((who, bname, code))
    for who, bname, code in sorted(assigns):
        s.add(M.Assignment(employee_id=emp[who].id, brand_id=brand[bname].id, process_id=proc[(bname, code)].id))

    for bname, code, wd, on, mn in REQUIREMENTS:
        s.add(M.CoverageRequirement(process_id=proc[(bname, code)].id, weekday=wd, on_date=on, min_required=mn))
    for d, n in HOLIDAYS:
        s.add(M.Holiday(date=d, name=n))
    for who, d, t in LEAVES:
        s.add(M.Leave(employee_id=emp[who].id, date=d, type=t))
    s.commit()


def reset_demo(s: Session) -> None:
    """Wipe everything and re-seed (used by POST /demo/reset and tests)."""
    for model in (M.DailyAssignment, M.Roster, M.Leave, M.Assignment, M.CoverageRequirement, M.Holiday,
                  M.Process, M.Brand, M.Employee, M.Pod):
        s.execute(delete(model))
    s.commit()
    seed(s)


def seed_if_empty(s: Session) -> None:
    if s.query(M.Employee).count() == 0:
        seed(s)
