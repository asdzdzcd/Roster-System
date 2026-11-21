def test_crud_validation_and_cascade(client):
    c = client
    c.post("/api/demo/reset")
    assert c.post("/api/employees", json={"name": "X", "pod_id": 999}).status_code == 422          # unknown pod
    assert c.post("/api/employees", json={"name": "X", "pod_id": 1, "preferred_off_weekdays": [9]}).status_code == 422
    b = c.post("/api/brands", json={"name": "Temp"}).json()["id"]
    assert c.post("/api/brands", json={"name": "Temp"}).status_code == 409                          # duplicate name
    p = c.post("/api/processes", json={"brand_id": b, "name": "CS", "calendar_type": "ALL_365"}).json()["id"]
    other = c.get("/api/processes").json()[0]
    assert c.post("/api/assignments", json={"employee_id": 1, "brand_id": other["brand_id"], "process_id": p}).status_code == 422
    assert c.post("/api/assignments", json={"employee_id": 1, "brand_id": b, "process_id": p}).status_code == 201
    assert c.post("/api/coverage-requirements", json={"process_id": p, "weekday": 1, "on_date": "2026-11-03", "min_required": 1}).status_code == 422
    assert c.delete(f"/api/brands/{b}").status_code == 204                                         # cascades process + assignment
    assert not [a for a in c.get("/api/assignments").json() if a["process_id"] == p]
    assert c.delete("/api/pods/1").status_code == 409                                              # pod still has employees


def test_pod_lead_flag_follows_pod(client):
    c = client
    c.post("/api/demo/reset")
    pod = c.get("/api/pods").json()[0]
    members = [e for e in c.get("/api/employees").json() if e["pod_id"] == pod["id"] and not e["is_pod_lead"]]
    c.put(f"/api/pods/{pod['id']}", json={"name": pod["name"], "lead_employee_id": members[0]["id"]})
    emps = {e["id"]: e for e in c.get("/api/employees").json()}
    assert emps[members[0]["id"]]["is_pod_lead"] and not emps[pod["lead_employee_id"]]["is_pod_lead"]
    c.post("/api/demo/reset")
