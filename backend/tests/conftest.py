import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"   # must be set before the app is imported

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        yield c
