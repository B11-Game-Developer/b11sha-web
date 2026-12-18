from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Any


class Gender(StrEnum):
    MALE = "male"
    FEMALE = "female"
    OTHER = "other"
    UNKNOWN = "unknown"


class DatabaseError(Exception):
    """数据库模块基础异常。"""


class ValidationError(DatabaseError):
    """字段校验失败。"""


class UserAlreadyExistsError(DatabaseError):
    """账号已存在（不区分大小写）。"""


class UserNotFoundError(DatabaseError):
    """未找到目标用户。"""


class InvalidCredentialsError(DatabaseError):
    """账号不存在或密码错误。"""


class RoomNotFoundError(DatabaseError):
    """未找到目标房间。"""


class RoomStateError(DatabaseError):
    """房间状态不允许当前操作（如已满、已开始、无权限、未准备）。"""


@dataclass(frozen=True, slots=True)
class User:
    id: int
    account: str
    password_hash: str
    nickname: str
    rank_tier: str
    avatar: str
    gender: Gender
    created_at: str
    updated_at: str

    def to_public_dict(self) -> dict[str, Any]:
        """返回不含密码哈希的公开用户信息。"""
        return {
            "id": self.id,
            "account": self.account,
            "nickname": self.nickname,
            "rank_tier": self.rank_tier,
            "avatar": self.avatar,
            "gender": self.gender.value,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


@dataclass(frozen=True, slots=True)
class RoomPlayer:
    user_id: int
    account: str
    nickname: str
    rank_tier: str
    avatar: str
    gender: Gender
    selected_general: str
    is_ready: bool
    joined_at: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "account": self.account,
            "nickname": self.nickname,
            "rank_tier": self.rank_tier,
            "avatar": self.avatar,
            "gender": self.gender.value,
            "selected_general": self.selected_general,
            "is_ready": self.is_ready,
            "joined_at": self.joined_at,
        }


@dataclass(frozen=True, slots=True)
class Room:
    id: int
    name: str
    mode: str
    host_id: int
    max_players: int
    status: str
    created_at: str
    players: list[RoomPlayer]

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "mode": self.mode,
            "host_id": self.host_id,
            "max_players": self.max_players,
            "status": self.status,
            "created_at": self.created_at,
            "player_count": len(self.players),
            "players": [p.to_dict() for p in self.players],
        }
