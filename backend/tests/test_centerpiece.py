"""Centerpiece: 100% -> leave for Alpha's employee on 20 Nov -> red gap -> ranked backups -> reassign -> 100%.
Also manual edits, publish gating and the UNRESOLVABLE path. One module so the roster is generated once."""
import pytest

M = "2026-11"


@pytest.fixture(scope="module")
def ctx(client):
    g = client.post("/api/rosters/generate", json={"month": M}).json()
    emps = {e["name"]: e["id"] for e in client.get("/api/employees").json()}
    return client, g["roster_id"], emps


def conflicts(c, rid):
    return c.get(f"/api/rosters/{rid}/conflicts").json()


def test_centerpiece_end_to_end(ctx):
    c, rid, emps = ctx
    assert c.get(f"/api/rosters/{M}").json()["kpis"]["coverage_pct"] == 100.0
    # change: approved leave for Alpha's dedicated employee on a required day
    r = c.post("/api/leaves", json={"employee_id": emps["Aarav Shah"], "date": "2026-11-20", "type": "LEAVE"})
    assert r.status_code == 201
    impact = r.json()["impact"]
    assert impact["coverage_after"] < 100.0 and {g["brand"] for g in impact["new_gaps"]} == {"Alpha"}
    assert impact["other_dates"] == [] and impact["affected_brands"] == ["Alpha"]   # no spill onto other days or brands
    gaps = [i for i in conflicts(c, rid) if i["type"] == "COVERAGE_GAP"]
    cs = next(g for g in gaps if g["process"] == "Customer Support")
    assert cs["severity"] == "RED" and cs["required"] == 1 and cs["available"] == 0
    assert "approved leave" in cs["reason"] or "available" in cs["reason"]
    # ranked backups: >= 2 pass, >= 1 fails with "Already allocated"
    alt = c.get(f"/api/conflicts/{cs['key']}/alternatives", params={"roster_id": rid}).json()
    assert alt["state"] == "REASSIGN"
    passing = [x for x in alt["candidates"] if x["passes"]]
    failing = [x for x in alt["candidates"] if not x["passes"]]
    assert len(passing) >= 2 and any("Already allocated" in x["reason"] for x in failing)
    assert alt["candidates"][0]["passes"] and alt["candidates"][0]["standby"]       # standby first
    # preview first, then confirm
    pick = passing[0]
    body = {"action": "REASSIGN", "employee_id": pick["employee_id"], "roster_id": rid}
    prev = c.post(f"/api/conflicts/{cs['key']}/resolve", json={**body, "preview": True}).json()
    assert prev["applied"] is False and prev["coverage_after"] == 100.0
    done = c.post(f"/api/conflicts/{cs['key']}/resolve", json=body).json()
    assert done["applied"] and done["message"] == "All hard constraints satisfied. Coverage restored to 100%."
    after = c.get(f"/api/rosters/{M}").json()
    assert after["kpis"]["coverage_pct"] == 100.0 and after["kpis"]["coverage_gaps"] == 0   # one duty covers BOTH Alpha processes


def test_manual_edit_blocks_and_confirms(ctx):
    c, rid, emps = ctx
    aarav, divya = emps["Aarav Shah"], emps["Divya Menon"]
    # blocked: on leave
    p = c.patch(f"/api/rosters/{rid}/cells", params={"preview": True},
                json={"employee_id": aarav, "date": "2026-11-20", "status": "STANDBY"}).json()
    assert p["blocked"] and "leave" in p["block_reason"]
    # blocked: not eligible for the brand
    brands = {b["name"]: b["id"] for b in c.get("/api/brands").json()}
    p = c.patch(f"/api/rosters/{rid}/cells", params={"preview": True},
                json={"employee_id": divya, "date": "2026-11-03", "status": "WORK", "brand_id": brands["Dune Beauty"]}).json()
    assert p["blocked"] and "not eligible" in p["block_reason"]
    # risky but allowed: taking Divya off her sole brand creates a gap -> needs confirm
    p = c.patch(f"/api/rosters/{rid}/cells", params={"preview": True},
                json={"employee_id": divya, "date": "2026-11-03", "status": "WEEKLY_OFF"}).json()
    assert not p["blocked"] and p["requires_confirm"] and p["coverage_after"] < p["coverage_before"]
    r = c.patch(f"/api/rosters/{rid}/cells", json={"employee_id": divya, "date": "2026-11-03", "status": "WEEKLY_OFF"})
    assert r.status_code == 409
    r = c.patch(f"/api/rosters/{rid}/cells", json={"employee_id": divya, "date": "2026-11-03", "status": "WEEKLY_OFF", "confirm": True})
    assert r.status_code == 200 and r.json()["applied"]
    assert any(i["type"] == "COVERAGE_GAP" and i["brand"] == "Verde Organics" for i in conflicts(c, rid))


def test_publish_blocked_until_clean_then_allowed(ctx):
    c, rid, _ = ctx
    r = c.post(f"/api/rosters/{rid}/publish")
    assert r.status_code == 409 and "blocked" in r.json()["detail"]
    v = c.post(f"/api/rosters/{rid}/validate").json()
    assert v["ok"] is False and v["status"] == "DRAFT"
    # keep unresolved is a no-op: the gap stays
    gap = next(i for i in conflicts(c, rid) if i["type"] == "COVERAGE_GAP")
    k = c.post(f"/api/conflicts/{gap['key']}/resolve", json={"action": "KEEP", "roster_id": rid}).json()
    assert k["kept"] and any(i["key"] == gap["key"] for i in conflicts(c, rid))
    # fix by reassigning
    alt = c.get(f"/api/conflicts/{gap['key']}/alternatives", params={"roster_id": rid}).json()
    pick = next(x for x in alt["candidates"] if x["passes"])
    c.post(f"/api/conflicts/{gap['key']}/resolve", json={"action": "REASSIGN", "employee_id": pick["employee_id"], "roster_id": rid})
    assert c.post(f"/api/rosters/{rid}/validate").json()["status"] == "VALIDATED"
    assert c.post(f"/api/rosters/{rid}/publish").json()["status"] == "PUBLISHED"
    # any later change reopens the roster as DRAFT
    c.post("/api/leaves", json={"employee_id": 5, "date": "2026-11-02", "type": "COMP_OFF"})
    assert c.get(f"/api/rosters/{M}").json()["roster"]["status"] == "DRAFT"


def test_unresolvable_when_no_backup_and_no_swap(client):
    c = client
    c.post("/api/demo/reset")
    pod = c.get("/api/pods").json()[0]["id"]
    b = c.post("/api/brands", json={"name": "Solo Co"}).json()["id"]
    p = c.post("/api/processes", json={"brand_id": b, "name": "Customer Support", "calendar_type": "ALL_365"}).json()["id"]
    e = c.post("/api/employees", json={"name": "Only Person", "pod_id": pod}).json()["id"]
    c.post("/api/assignments", json={"employee_id": e, "brand_id": b, "process_id": p})
    c.post("/api/coverage-requirements", json={"process_id": p, "min_required": 1})
    rid = c.post("/api/rosters/generate", json={"month": "2026-12"}).json()["roster_id"]
    gaps = [i for i in c.get(f"/api/rosters/{rid}/conflicts").json() if i["brand"] == "Solo Co" and i["type"] == "COVERAGE_GAP"]
    assert gaps                                                          # sole employee must rest: reported, not hidden
    alt = c.get(f"/api/conflicts/{gaps[0]['key']}/alternatives", params={"roster_id": rid}).json()
    assert alt["state"] == "UNRESOLVABLE" and "UNRESOLVABLE" in alt["message"]
    assert c.post(f"/api/rosters/{rid}/publish").status_code == 409
