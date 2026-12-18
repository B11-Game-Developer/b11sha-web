from __future__ import annotations

import sqlite3
import tempfile
import time
import unittest
from pathlib import Path

from b11sha_db import (
    Gender,
    InvalidCredentialsError,
    UserAlreadyExistsError,
    UserNotFoundError,
    UserRepository,
    ValidationError,
    verify_password,
)


class TestUserRepository(unittest.TestCase):
    def setUp(self) -> None:
        self.repo = UserRepository(":memory:")
        self.repo.init_db()

    def tearDown(self) -> None:
        self.repo.close()

    def test_init_db_is_idempotent(self) -> None:
        self.repo.init_db()
        self.assertEqual(self.repo.list_users(), [])

    def test_create_and_fetch_user(self) -> None:
        user = self.repo.create_user(
            account="Player_01",
            password="secret_password",
            nickname="于天雨",
            rank_tier="骁将",
            avatar="b11__yutianyu",
            gender="female",
        )
        self.assertEqual(user.id, 1)
        self.assertEqual(user.account, "Player_01")
        self.assertEqual(user.nickname, "于天雨")
        self.assertEqual(user.rank_tier, "骁将")
        self.assertEqual(user.avatar, "b11__yutianyu")
        self.assertEqual(user.gender, Gender.FEMALE)
        self.assertNotEqual(user.password_hash, "secret_password")
        self.assertTrue(verify_password("secret_password", user.password_hash))

        # 账号查询不区分大小写
        fetched = self.repo.get_by_account("player_01")
        self.assertEqual(fetched, user)
        self.assertEqual(self.repo.get_by_id(user.id), user)
        self.assertNotIn("password_hash", user.to_public_dict())

    def test_duplicate_account_case_insensitive(self) -> None:
        self.repo.create_user(account="Alice", password="password1", nickname="A")
        with self.assertRaises(UserAlreadyExistsError):
            self.repo.create_user(account="alice", password="password2", nickname="B")

    def test_authenticate(self) -> None:
        created = self.repo.create_user(account="bob_99", password="mypassword", nickname="Bob")
        self.assertEqual(self.repo.authenticate("BOB_99", "mypassword"), created)

        with self.assertRaises(InvalidCredentialsError):
            self.repo.authenticate("bob_99", "wrong")
        with self.assertRaises(InvalidCredentialsError):
            self.repo.authenticate("nonexistent", "mypassword")

    def test_validation_errors(self) -> None:
        with self.assertRaises(ValidationError):
            self.repo.create_user(account="ab", password="password", nickname="TooShort")
        with self.assertRaises(ValidationError):
            self.repo.create_user(account="bad space", password="password", nickname="Space")
        with self.assertRaises(ValidationError):
            self.repo.create_user(account="valid_user", password="123", nickname="ShortPw")
        with self.assertRaises(ValidationError):
            self.repo.create_user(account="valid_user", password="password", nickname="   ")
        with self.assertRaises(ValidationError):
            self.repo.create_user(
                account="valid_user", password="password", nickname="BadGender", gender="invalid"
            )

    def test_update_profile_and_trigger(self) -> None:
        user = self.repo.create_user(account="charlie", password="password", nickname="C")
        time.sleep(0.01)
        updated = self.repo.update_profile(
            user.id,
            nickname="查理",
            rank_tier="大都督",
            avatar="b11__wangsiyuan",
            gender=Gender.MALE,
        )
        self.assertEqual(updated.nickname, "查理")
        self.assertEqual(updated.rank_tier, "大都督")
        self.assertEqual(updated.avatar, "b11__wangsiyuan")
        self.assertEqual(updated.gender, Gender.MALE)
        self.assertEqual(updated.created_at, user.created_at)
        self.assertGreater(updated.updated_at, user.updated_at)

        # 未传入字段保持原值
        partial = self.repo.update_profile(user.id, rank_tier="枭雄")
        self.assertEqual(partial.nickname, "查理")
        self.assertEqual(partial.rank_tier, "枭雄")

        with self.assertRaises(UserNotFoundError):
            self.repo.update_profile(9999, nickname="Ghost")

    def test_change_password(self) -> None:
        user = self.repo.create_user(account="dave", password="old_password", nickname="Dave")
        with self.assertRaises(InvalidCredentialsError):
            self.repo.change_password(user.id, "wrong_old", "new_password")

        self.repo.change_password(user.id, "old_password", "new_password")
        with self.assertRaises(InvalidCredentialsError):
            self.repo.authenticate("dave", "old_password")
        self.assertEqual(self.repo.authenticate("dave", "new_password").id, user.id)

        with self.assertRaises(UserNotFoundError):
            self.repo.change_password(9999, "old_password", "new_password")

    def test_list_and_delete_users(self) -> None:
        u1 = self.repo.create_user(account="user1", password="password", nickname="U1")
        u2 = self.repo.create_user(account="user2", password="password", nickname="U2")
        u3 = self.repo.create_user(account="user3", password="password", nickname="U3")

        self.assertEqual(self.repo.list_users(limit=2, offset=1), [u2, u3])
        self.assertTrue(self.repo.delete_user(u1.id))
        self.assertFalse(self.repo.delete_user(u1.id))
        self.assertIsNone(self.repo.get_by_id(u1.id))

    def test_file_backed_wal_mode(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db_file = Path(tmpdir) / "nested" / "test.db"
            with UserRepository(db_file) as repo:
                repo.init_db()
                repo.create_user(account="fileuser", password="password", nickname="File")
            with sqlite3.connect(db_file) as conn:
                mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
                count = conn.execute("SELECT COUNT(*) FROM users;").fetchone()[0]
            self.assertEqual(mode.lower(), "wal")
            self.assertEqual(count, 1)


if __name__ == "__main__":
    unittest.main()
