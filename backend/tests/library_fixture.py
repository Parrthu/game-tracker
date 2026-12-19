"""Local test app. Its identity exists only in memory and its database is temporary."""
import os
from pathlib import Path
import re
import socket
import sys
import tempfile
from datetime import datetime, timezone

work_dir = tempfile.TemporaryDirectory(prefix="game-tracker-fixture-")
database = Path(work_dir.name) / "library.sqlite3"
os.chdir(work_dir.name)
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{database}"
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["STEAM_API_KEY"] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import Request
from fastapi.responses import JSONResponse
from app.main import app
from app.models.user import User
from app.routers.auth import get_current_active_user


def fixture_user(request: Request) -> User:
    return User(
        id=102 if request.headers.get("x-fixture-owner") == "second" else 101,
        username="本地试用",
        email="fixture@example.com",
        is_active=True,
        is_demo=False,
        created_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
    )


app.dependency_overrides[get_current_active_user] = fixture_user


@app.middleware("http")
async def fixture_routes(request: Request, call_next):
    if request.url.path in {"/health", "/auth/me", "/games/all", "/games/search", "/games/library/stats"}:
        if request.method == "GET":
            return await call_next(request)
    elif re.fullmatch(r"/games/library(?:/manual|/\d+)?", request.url.path):
        return await call_next(request)
    return JSONResponse({"detail": "Unavailable in local fixture"}, status_code=403)


if __name__ == "__main__":
    import asyncio
    import sqlite3
    import uvicorn
    from app.core.database import init_db

    asyncio.run(init_db())
    with sqlite3.connect(database) as connection:
        connection.execute("INSERT INTO games(name) VALUES ('Velvet Comet Workshop')")

    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        print(f"FIXTURE_PORT={listener.getsockname()[1]}", flush=True)
        uvicorn.Server(uvicorn.Config(app, access_log=False, log_level="warning")).run(sockets=[listener])
