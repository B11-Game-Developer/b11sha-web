#!/usr/bin/env python3
"""b11sha 用户系统 Flask 后端入口（登录 / 注册 / 个人资料 / 修改密码）。"""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Any

from flask import Flask, g, jsonify, request, send_from_directory, session

from b11sha_db import (
    GENERALS,
    InvalidCredentialsError,
    RoomNotFoundError,
    RoomStateError,
    UserAlreadyExistsError,
    UserNotFoundError,
    UserRepository,
    ValidationError,
)

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DEFAULT_DB_PATH = BASE_DIR / "data" / "b11sha.db"


def create_app(
    *,
    db_path: str | Path | None = None,
    secret_key: str | None = None,
    testing: bool = False,
) -> Flask:
    app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")
    resolved_db = str(db_path or os.environ.get("B11SHA_DB_PATH") or DEFAULT_DB_PATH)

    app.config.update(
        DB_PATH=resolved_db,
        SECRET_KEY=secret_key or os.environ.get("B11SHA_SECRET_KEY") or secrets.token_hex(32),
        TESTING=testing,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        JSON_AS_ASCII=False,
    )

    with UserRepository(resolved_db) as repo:
        repo.init_db()

    def get_repo() -> UserRepository:
        repo = g.get("user_repo")
        if repo is None:
            repo = UserRepository(app.config["DB_PATH"])
            g.user_repo = repo
        return repo

    @app.teardown_appcontext
    def close_repo(_exc: BaseException | None) -> None:
        repo = g.pop("user_repo", None)
        if repo is not None:
            repo.close()

    def get_json_body() -> dict[str, Any]:
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ValidationError("请求体必须为 JSON 对象")
        return data

    def require_user_id() -> int | None:
        user_id = session.get("user_id")
        return int(user_id) if isinstance(user_id, int) else None

    @app.errorhandler(ValidationError)
    def handle_validation(exc: ValidationError):
        return jsonify({"error": str(exc)}), 400

    @app.errorhandler(InvalidCredentialsError)
    def handle_credentials(exc: InvalidCredentialsError):
        return jsonify({"error": str(exc)}), 401

    @app.errorhandler(UserNotFoundError)
    def handle_not_found(exc: UserNotFoundError):
        return jsonify({"error": str(exc)}), 404

    @app.errorhandler(RoomNotFoundError)
    def handle_room_not_found(exc: RoomNotFoundError):
        return jsonify({"error": str(exc)}), 404

    @app.errorhandler(UserAlreadyExistsError)
    def handle_conflict(exc: UserAlreadyExistsError):
        return jsonify({"error": str(exc)}), 409

    @app.errorhandler(RoomStateError)
    def handle_room_state(exc: RoomStateError):
        return jsonify({"error": str(exc)}), 409

    @app.get("/")
    def index():
        return send_from_directory(STATIC_DIR, "index.html")

    @app.get("/api/me")
    def api_me():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "未登录"}), 401
        user = get_repo().get_by_id(user_id)
        if user is None:
            session.clear()
            return jsonify({"error": "会话已失效，请重新登录"}), 401
        return jsonify({"user": user.to_public_dict()}), 200

    @app.post("/api/register")
    def api_register():
        data = get_json_body()
        user = get_repo().create_user(
            account=str(data.get("account", "")),
            password=str(data.get("password", "")),
            nickname=str(data.get("nickname", "")),
            rank_tier=str(data.get("rank_tier") or "未定级"),
            avatar=str(data.get("avatar", "")),
            gender=str(data.get("gender") or "unknown"),
        )
        session.clear()
        session["user_id"] = user.id
        return jsonify({"user": user.to_public_dict()}), 201

    @app.post("/api/login")
    def api_login():
        data = get_json_body()
        user = get_repo().authenticate(
            account=str(data.get("account", "")),
            password=str(data.get("password", "")),
        )
        session.clear()
        session["user_id"] = user.id
        return jsonify({"user": user.to_public_dict()}), 200

    @app.post("/api/logout")
    def api_logout():
        session.clear()
        return jsonify({"ok": True}), 200

    @app.patch("/api/me")
    def api_update_me():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        data = get_json_body()
        allowed_fields = ("nickname", "rank_tier", "avatar", "gender")
        kwargs = {field: data[field] for field in allowed_fields if field in data}
        user = get_repo().update_profile(user_id, **kwargs)
        return jsonify({"user": user.to_public_dict()}), 200

    @app.post("/api/me/password")
    def api_change_password():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        data = get_json_body()
        get_repo().change_password(
            user_id=user_id,
            old_password=str(data.get("old_password", "")),
            new_password=str(data.get("new_password", "")),
        )
        return jsonify({"ok": True}), 200

    # ── 武将目录 / 玩家榜 / 游戏房间 ─────────────────────────────────

    @app.get("/api/generals")
    def api_generals():
        return jsonify({"generals": GENERALS}), 200

    @app.get("/api/players")
    def api_players():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        users = get_repo().list_users(limit=100, offset=0)
        return jsonify({"players": [u.to_public_dict() for u in users]}), 200

    @app.get("/api/rooms")
    def api_list_rooms():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        repo = get_repo()
        rooms = [r.to_dict() for r in repo.list_rooms()]
        my_room = repo.get_user_room(user_id)
        return jsonify({"rooms": rooms, "my_room_id": my_room.id if my_room else None}), 200

    @app.post("/api/rooms")
    def api_create_room():
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        data = get_json_body()
        room = get_repo().create_room(
            host_id=user_id,
            name=str(data.get("name", "")),
            mode=str(data.get("mode") or "身份局"),
            max_players=data.get("max_players", 5),
        )
        return jsonify({"room": room.to_dict()}), 201

    @app.post("/api/rooms/<int:room_id>/join")
    def api_join_room(room_id: int):
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        room = get_repo().join_room(room_id=room_id, user_id=user_id)
        return jsonify({"room": room.to_dict()}), 200

    @app.post("/api/rooms/<int:room_id>/leave")
    def api_leave_room(room_id: int):
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        room = get_repo().leave_room(room_id=room_id, user_id=user_id)
        return jsonify({"room": room.to_dict() if room else None}), 200

    @app.patch("/api/rooms/<int:room_id>/me")
    def api_update_room_me(room_id: int):
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        data = get_json_body()
        kwargs: dict[str, Any] = {}
        if "selected_general" in data:
            kwargs["selected_general"] = data["selected_general"]
        if "is_ready" in data:
            kwargs["is_ready"] = bool(data["is_ready"])
        room = get_repo().update_room_player(room_id=room_id, user_id=user_id, **kwargs)
        return jsonify({"room": room.to_dict()}), 200

    @app.post("/api/rooms/<int:room_id>/start")
    def api_start_room(room_id: int):
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        room = get_repo().set_room_status(room_id=room_id, actor_id=user_id, status="playing")
        return jsonify({"room": room.to_dict()}), 200

    @app.post("/api/rooms/<int:room_id>/finish")
    def api_finish_room(room_id: int):
        user_id = require_user_id()
        if user_id is None:
            return jsonify({"error": "请先登录"}), 401
        room = get_repo().set_room_status(room_id=room_id, actor_id=user_id, status="waiting")
        return jsonify({"room": room.to_dict()}), 200

    return app


app = create_app()


if __name__ == "__main__":
    host = os.environ.get("B11SHA_HOST", "127.0.0.1")
    port = int(os.environ.get("B11SHA_PORT", "5000"))
    print(f"b11sha 用户系统已启动: http://{host}:{port}")
    app.run(host=host, port=port, debug=False)
