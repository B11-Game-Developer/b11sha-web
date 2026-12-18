from __future__ import annotations

import re
import sqlite3
from pathlib import Path
from typing import Self

from .generals import GENERAL_IDS
from .models import (
    Gender,
    InvalidCredentialsError,
    Room,
    RoomNotFoundError,
    RoomPlayer,
    RoomStateError,
    User,
    UserAlreadyExistsError,
    UserNotFoundError,
    ValidationError,
)
from .security import hash_password, verify_password

DEFAULT_SCHEMA_PATH = Path(__file__).resolve().parent.parent / "schema.sql"
_ACCOUNT_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
_ALLOWED_MODES = {"身份局", "国战", "单挑", "欢乐成双"}
_UNSET = object()


class UserRepository:
    """基于 SQLite 3 的用户数据访问层。"""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = str(db_path)
        self._conn = self._connect(self.db_path)

    @staticmethod
    def _connect(db_path: str) -> sqlite3.Connection:
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        if db_path != ":memory:":
            conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def __enter__(self) -> Self:
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()

    def close(self) -> None:
        self._conn.close()

    def init_db(self, schema_path: str | Path = DEFAULT_SCHEMA_PATH) -> None:
        """执行建表脚本（幂等）。"""
        sql = Path(schema_path).read_text(encoding="utf-8")
        self._conn.executescript(sql)

    @staticmethod
    def _row_to_user(row: sqlite3.Row) -> User:
        return User(
            id=row["id"],
            account=row["account"],
            password_hash=row["password_hash"],
            nickname=row["nickname"],
            rank_tier=row["rank_tier"],
            avatar=row["avatar"],
            gender=Gender(row["gender"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    @staticmethod
    def _validate_account(account: str) -> str:
        value = account.strip()
        if not _ACCOUNT_PATTERN.fullmatch(value):
            raise ValidationError("账号须为 3-32 位字母、数字或 _ . - 字符")
        return value

    @staticmethod
    def _validate_password(password: str) -> str:
        if not isinstance(password, str) or len(password) < 6 or len(password) > 128:
            raise ValidationError("密码长度须在 6-128 个字符之间")
        return password

    @staticmethod
    def _validate_text(value: str, field_name: str, min_len: int, max_len: int) -> str:
        if not isinstance(value, str):
            raise ValidationError(f"{field_name}必须为字符串")
        cleaned = value.strip()
        if not (min_len <= len(cleaned) <= max_len):
            raise ValidationError(f"{field_name}长度须在 {min_len}-{max_len} 个字符之间")
        return cleaned

    @staticmethod
    def _validate_gender(gender: Gender | str) -> Gender:
        if isinstance(gender, Gender):
            return gender
        try:
            return Gender(gender.strip().lower())
        except (ValueError, AttributeError) as exc:
            allowed = ", ".join(g.value for g in Gender)
            raise ValidationError(f"性别仅支持: {allowed}") from exc

    def create_user(
        self,
        *,
        account: str,
        password: str,
        nickname: str,
        rank_tier: str = "未定级",
        avatar: str = "",
        gender: Gender | str = Gender.UNKNOWN,
    ) -> User:
        clean_account = self._validate_account(account)
        self._validate_password(password)
        clean_nickname = self._validate_text(nickname, "名称", 1, 32)
        clean_rank = self._validate_text(rank_tier, "段位", 1, 32)
        clean_avatar = self._validate_text(avatar, "头像", 0, 512)
        clean_gender = self._validate_gender(gender)
        pw_hash = hash_password(password)

        try:
            with self._conn:
                cursor = self._conn.execute(
                    """
                    INSERT INTO users (account, password_hash, nickname, rank_tier, avatar, gender)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        clean_account,
                        pw_hash,
                        clean_nickname,
                        clean_rank,
                        clean_avatar,
                        clean_gender.value,
                    ),
                )
        except sqlite3.IntegrityError as exc:
            if "UNIQUE constraint failed: users.account" in str(exc):
                raise UserAlreadyExistsError(f"账号 '{clean_account}' 已存在") from exc
            raise ValidationError(f"写入用户失败: {exc}") from exc

        user = self.get_by_id(int(cursor.lastrowid))
        assert user is not None
        return user

    def get_by_id(self, user_id: int) -> User | None:
        row = self._conn.execute(
            "SELECT * FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return self._row_to_user(row) if row is not None else None

    def get_by_account(self, account: str) -> User | None:
        row = self._conn.execute(
            "SELECT * FROM users WHERE account = ?",
            (account.strip(),),
        ).fetchone()
        return self._row_to_user(row) if row is not None else None

    def authenticate(self, account: str, password: str) -> User:
        user = self.get_by_account(account)
        if user is None or not verify_password(password, user.password_hash):
            raise InvalidCredentialsError("账号或密码错误")
        return user

    def list_users(self, *, limit: int = 50, offset: int = 0) -> list[User]:
        if limit < 1 or offset < 0:
            raise ValidationError("limit 必须 >= 1 且 offset 必须 >= 0")
        rows = self._conn.execute(
            "SELECT * FROM users ORDER BY id ASC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
        return [self._row_to_user(row) for row in rows]

    def update_profile(
        self,
        user_id: int,
        *,
        nickname: str | object = _UNSET,
        rank_tier: str | object = _UNSET,
        avatar: str | object = _UNSET,
        gender: Gender | str | object = _UNSET,
    ) -> User:
        """部分更新用户资料（仅更新传入的字段）。"""
        updates: list[str] = []
        params: list[object] = []

        if nickname is not _UNSET:
            updates.append("nickname = ?")
            params.append(self._validate_text(nickname, "名称", 1, 32))  # type: ignore[arg-type]
        if rank_tier is not _UNSET:
            updates.append("rank_tier = ?")
            params.append(self._validate_text(rank_tier, "段位", 1, 32))  # type: ignore[arg-type]
        if avatar is not _UNSET:
            updates.append("avatar = ?")
            params.append(self._validate_text(avatar, "头像", 0, 512))  # type: ignore[arg-type]
        if gender is not _UNSET:
            updates.append("gender = ?")
            params.append(self._validate_gender(gender).value)  # type: ignore[arg-type]

        if not updates:
            existing = self.get_by_id(user_id)
            if existing is None:
                raise UserNotFoundError(f"用户 id={user_id} 不存在")
            return existing

        params.append(user_id)
        with self._conn:
            cursor = self._conn.execute(
                f"UPDATE users SET {', '.join(updates)} WHERE id = ?",
                params,
            )
            if cursor.rowcount == 0:
                raise UserNotFoundError(f"用户 id={user_id} 不存在")

        updated = self.get_by_id(user_id)
        assert updated is not None
        return updated

    def change_password(self, user_id: int, old_password: str, new_password: str) -> None:
        user = self.get_by_id(user_id)
        if user is None:
            raise UserNotFoundError(f"用户 id={user_id} 不存在")
        if not verify_password(old_password, user.password_hash):
            raise InvalidCredentialsError("原密码错误")
        self._validate_password(new_password)
        new_hash = hash_password(new_password)
        with self._conn:
            self._conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (new_hash, user_id),
            )

    def delete_user(self, user_id: int) -> bool:
        with self._conn:
            cursor = self._conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
            return cursor.rowcount > 0

    # ── 游戏大厅房间管理 ─────────────────────────────────────────────

    def _get_room_players(self, room_id: int) -> list[RoomPlayer]:
        rows = self._conn.execute(
            """
            SELECT
                rp.user_id, rp.selected_general, rp.is_ready, rp.joined_at,
                u.account, u.nickname, u.rank_tier, u.avatar, u.gender
            FROM room_players rp
            JOIN users u ON u.id = rp.user_id
            WHERE rp.room_id = ?
            ORDER BY rp.joined_at ASC, rp.user_id ASC
            """,
            (room_id,),
        ).fetchall()
        return [
            RoomPlayer(
                user_id=row["user_id"],
                account=row["account"],
                nickname=row["nickname"],
                rank_tier=row["rank_tier"],
                avatar=row["avatar"],
                gender=Gender(row["gender"]),
                selected_general=row["selected_general"],
                is_ready=bool(row["is_ready"]),
                joined_at=row["joined_at"],
            )
            for row in rows
        ]

    def _row_to_room(self, row: sqlite3.Row) -> Room:
        return Room(
            id=row["id"],
            name=row["name"],
            mode=row["mode"],
            host_id=row["host_id"],
            max_players=row["max_players"],
            status=row["status"],
            created_at=row["created_at"],
            players=self._get_room_players(row["id"]),
        )

    def get_room(self, room_id: int) -> Room | None:
        row = self._conn.execute("SELECT * FROM rooms WHERE id = ?", (room_id,)).fetchone()
        return self._row_to_room(row) if row is not None else None

    def get_user_room(self, user_id: int) -> Room | None:
        row = self._conn.execute(
            """
            SELECT r.*
            FROM rooms r
            JOIN room_players rp ON rp.room_id = r.id
            WHERE rp.user_id = ?
            """,
            (user_id,),
        ).fetchone()
        return self._row_to_room(row) if row is not None else None

    def list_rooms(self) -> list[Room]:
        rows = self._conn.execute(
            "SELECT * FROM rooms ORDER BY CASE status WHEN 'waiting' THEN 0 ELSE 1 END, id DESC"
        ).fetchall()
        return [self._row_to_room(row) for row in rows]

    def create_room(
        self,
        *,
        host_id: int,
        name: str,
        mode: str = "身份局",
        max_players: int = 5,
    ) -> Room:
        user = self.get_by_id(host_id)
        if user is None:
            raise UserNotFoundError(f"用户 id={host_id} 不存在")
        if self.get_user_room(host_id) is not None:
            raise RoomStateError("你已在其他房间中，请先退出当前房间")

        clean_name = self._validate_text(name, "房间名", 1, 32)
        if mode not in _ALLOWED_MODES:
            raise ValidationError(f"模式仅支持: {', '.join(sorted(_ALLOWED_MODES))}")
        try:
            cap = int(max_players)
        except (TypeError, ValueError) as exc:
            raise ValidationError("最大人数必须为整数") from exc
        if not (2 <= cap <= 8):
            raise ValidationError("最大人数须在 2-8 之间")

        default_general = user.avatar if user.avatar in GENERAL_IDS else ""

        with self._conn:
            cursor = self._conn.execute(
                "INSERT INTO rooms (name, mode, host_id, max_players) VALUES (?, ?, ?, ?)",
                (clean_name, mode, host_id, cap),
            )
            room_id = int(cursor.lastrowid)
            self._conn.execute(
                """
                INSERT INTO room_players (room_id, user_id, selected_general, is_ready)
                VALUES (?, ?, ?, 1)
                """,
                (room_id, host_id, default_general),
            )

        room = self.get_room(room_id)
        assert room is not None
        return room

    def join_room(self, *, room_id: int, user_id: int) -> Room:
        user = self.get_by_id(user_id)
        if user is None:
            raise UserNotFoundError(f"用户 id={user_id} 不存在")
        room = self.get_room(room_id)
        if room is None:
            raise RoomNotFoundError(f"房间 #{room_id} 不存在")
        if any(p.user_id == user_id for p in room.players):
            return room
        if self.get_user_room(user_id) is not None:
            raise RoomStateError("你已在其他房间中，请先退出当前房间")
        if room.status != "waiting":
            raise RoomStateError("该房间已在对局中，无法加入")
        if len(room.players) >= room.max_players:
            raise RoomStateError("该房间已满员")

        default_general = user.avatar if user.avatar in GENERAL_IDS else ""
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO room_players (room_id, user_id, selected_general, is_ready)
                VALUES (?, ?, ?, 0)
                """,
                (room_id, user_id, default_general),
            )

        updated = self.get_room(room_id)
        assert updated is not None
        return updated

    def leave_room(self, *, room_id: int, user_id: int) -> Room | None:
        room = self.get_room(room_id)
        if room is None:
            raise RoomNotFoundError(f"房间 #{room_id} 不存在")
        if not any(p.user_id == user_id for p in room.players):
            raise RoomStateError("你不在该房间中")

        with self._conn:
            self._conn.execute(
                "DELETE FROM room_players WHERE room_id = ? AND user_id = ?",
                (room_id, user_id),
            )
            remaining = self._conn.execute(
                "SELECT user_id FROM room_players WHERE room_id = ? ORDER BY joined_at ASC, user_id ASC",
                (room_id,),
            ).fetchall()
            if not remaining:
                self._conn.execute("DELETE FROM rooms WHERE id = ?", (room_id,))
                return None
            if room.host_id == user_id:
                new_host_id = int(remaining[0]["user_id"])
                self._conn.execute(
                    "UPDATE rooms SET host_id = ? WHERE id = ?",
                    (new_host_id, room_id),
                )

        return self.get_room(room_id)

    def update_room_player(
        self,
        *,
        room_id: int,
        user_id: int,
        selected_general: str | object = _UNSET,
        is_ready: bool | object = _UNSET,
    ) -> Room:
        room = self.get_room(room_id)
        if room is None:
            raise RoomNotFoundError(f"房间 #{room_id} 不存在")
        if not any(p.user_id == user_id for p in room.players):
            raise RoomStateError("你不在该房间中")
        if room.status != "waiting":
            raise RoomStateError("对局进行中，无法更改选将或准备状态")

        updates: list[str] = []
        params: list[object] = []

        if selected_general is not _UNSET:
            gid = str(selected_general).strip()
            if gid and gid not in GENERAL_IDS:
                raise ValidationError(f"未知武将标识: {gid}")
            updates.append("selected_general = ?")
            params.append(gid)
        if is_ready is not _UNSET:
            updates.append("is_ready = ?")
            params.append(1 if bool(is_ready) else 0)

        if updates:
            params.extend([room_id, user_id])
            with self._conn:
                self._conn.execute(
                    f"UPDATE room_players SET {', '.join(updates)} WHERE room_id = ? AND user_id = ?",
                    params,
                )

        updated = self.get_room(room_id)
        assert updated is not None
        return updated

    def set_room_status(self, *, room_id: int, actor_id: int, status: str) -> Room:
        room = self.get_room(room_id)
        if room is None:
            raise RoomNotFoundError(f"房间 #{room_id} 不存在")
        if room.host_id != actor_id:
            raise RoomStateError("仅房主可以开始或结束对局")
        if status not in ("waiting", "playing"):
            raise ValidationError("房间状态仅支持 waiting 或 playing")
        if status == "playing":
            if room.status == "playing":
                return room
            if not all(p.is_ready for p in room.players):
                raise RoomStateError("尚有玩家未准备，无法开始对局")

        with self._conn:
            self._conn.execute("UPDATE rooms SET status = ? WHERE id = ?", (status, room_id))
            if status == "waiting":
                self._conn.execute(
                    "UPDATE room_players SET is_ready = CASE WHEN user_id = ? THEN 1 ELSE 0 END WHERE room_id = ?",
                    (room.host_id, room_id),
                )

        updated = self.get_room(room_id)
        assert updated is not None
        return updated
