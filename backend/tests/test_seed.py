"""Seed shape + a real generate through the API."""
from collections import Counter


def test_seed_shape(client):
    emps = client.get("/api/employees").json()
    assert len(emps) == 30 and sum(e["is_pod_lead"] for e in emps) == 4
    assert len(client.get("/api/pods").json()) == 4 and len(client.get("/api/brands").json()) == 20
    procs = client.get("/api/processes").json()
    per_brand = Counter(p["brand_id"] for p in procs)
    assert all(2 <= n <= 3 for n in per_brand.values())
    assigns = client.get("/api/assignments").json()
    agents = {e["id"] for e in emps if not e["is_pod_lead"]}
    dedicated = Counter(a["brand_id"] for a in assigns if a["employee_id"] in agents)
    # 16 brands have exactly one agent working on them (the 80%); the rest have 2-3
    singles = sum(1 for b in per_brand if len({a["employee_id"] for a in assigns if a["brand_id"] == b and a["employee_id"] in agents}) == 1)
    assert singles >= 16
    assert len(client.get("/api/holidays").json()) >= 3


def test_seeded_roster_is_100_percent_and_deterministic(client):
    a = client.post("/api/rosters/generate", json={"month": "2026-11"}).json()
    assert a["result"] == "FEASIBLE" and a["coverage_pct"] == 100.0 and a["gaps"] == 0 and a["resource_conflicts"] == 0
    assert a["preference_violations"] >= 1                           # the two clashing preferences show as yellow
    r1 = client.get("/api/rosters/2026-11").json()
    client.post("/api/rosters/generate", json={"month": "2026-11"})
    r2 = client.get("/api/rosters/2026-11").json()
    assert r1["cells"] == r2["cells"]                                # same input, same output
    assert not [i for i in r1["issues"] if i["type"] == "REST_VIOLATION"]
    assert r1["kpis"]["employees_total"] == 30
