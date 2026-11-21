"""App factory. One deployable: the API lives under /api and the built React app is served from /."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .api import crud, rosters
from .config import settings
from .db import Base, SessionLocal, engine
from .seed import seed_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as s:
        seed_if_empty(s)
    yield


def create_app() -> FastAPI:
    app = FastAPI(title="Smart Roster Management System", lifespan=lifespan)
    app.include_router(rosters.router, prefix="/api")
    app.include_router(crud.router, prefix="/api")
    app.get("/health", include_in_schema=False)(lambda: {"status": "ok"})

    dist = Path(os.environ.get("FRONTEND_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist"))
    if dist.is_dir():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            f = dist / path
            return FileResponse(f if path and f.is_file() else dist / "index.html")
    return app


app = create_app()
