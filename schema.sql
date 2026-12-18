-- b11sha 用户与游戏大厅数据库建表脚本 (SQLite 3)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    account       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,
    nickname      TEXT    NOT NULL,
    rank_tier     TEXT    NOT NULL DEFAULT '未定级',
    avatar        TEXT    NOT NULL DEFAULT '',
    gender        TEXT    NOT NULL DEFAULT 'unknown',
    created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    CHECK (length(trim(account)) BETWEEN 3 AND 32),
    CHECK (length(password_hash) > 0),
    CHECK (length(trim(nickname)) BETWEEN 1 AND 32),
    CHECK (length(trim(rank_tier)) BETWEEN 1 AND 32),
    CHECK (length(avatar) <= 512),
    CHECK (gender IN ('male', 'female', 'other', 'unknown'))
);

CREATE INDEX IF NOT EXISTS idx_users_nickname ON users (nickname);
CREATE INDEX IF NOT EXISTS idx_users_rank_tier ON users (rank_tier);

CREATE TRIGGER IF NOT EXISTS trg_users_updated_at
AFTER UPDATE ON users
FOR EACH ROW
WHEN NEW.updated_at = OLD.updated_at
BEGIN
    UPDATE users
    SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = OLD.id;
END;

-- 游戏大厅房间表
CREATE TABLE IF NOT EXISTS rooms (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    mode        TEXT    NOT NULL DEFAULT '身份局',
    host_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    max_players INTEGER NOT NULL DEFAULT 5,
    status      TEXT    NOT NULL DEFAULT 'waiting',
    created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    CHECK (length(trim(name)) BETWEEN 1 AND 32),
    CHECK (mode IN ('身份局', '国战', '单挑', '欢乐成双')),
    CHECK (max_players BETWEEN 2 AND 8),
    CHECK (status IN ('waiting', 'playing'))
);

-- 房间座位表（每名玩家同一时间仅可在一个房间内）
CREATE TABLE IF NOT EXISTS room_players (
    room_id          INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id          INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    selected_general TEXT    NOT NULL DEFAULT '',
    is_ready         INTEGER NOT NULL DEFAULT 0,
    joined_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),

    PRIMARY KEY (room_id, user_id),
    CHECK (length(selected_general) <= 64),
    CHECK (is_ready IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_room_players_room_id ON room_players (room_id);
