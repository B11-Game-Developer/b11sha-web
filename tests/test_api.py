from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app import create_app


class TestAuthAPI(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmpdir.name) / "api_test.db"
        self.app = create_app(db_path=self.db_path, secret_key="test-secret", testing=True)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_index_and_unauthorized_me(self) -> None:
        with self.client.get("/") as res:
            self.assertEqual(res.status_code, 200)
            self.assertIn("B11杀", res.get_data(as_text=True))

        me = self.client.get("/api/me")
        self.assertEqual(me.status_code, 401)

    def test_register_login_logout_flow(self) -> None:
        # 注册并自动登录
        reg = self.client.post(
            "/api/register",
            json={
                "account": "TestUser",
                "password": "password123",
                "nickname": "测试玩家",
                "rank_tier": "校尉",
                "avatar": "b11__yutianyu",
                "gender": "female",
            },
        )
        self.assertEqual(reg.status_code, 201)
        user = reg.get_json()["user"]
        self.assertEqual(user["account"], "TestUser")
        self.assertEqual(user["nickname"], "测试玩家")
        self.assertNotIn("password_hash", user)

        # 重复账号（不区分大小写）返回 409
        dup = self.client.post(
            "/api/register",
            json={"account": "testuser", "password": "password123", "nickname": "重复"},
        )
        self.assertEqual(dup.status_code, 409)

        # 已登录查询 /api/me
        me = self.client.get("/api/me")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.get_json()["user"]["account"], "TestUser")

        # 退出登录
        self.assertEqual(self.client.post("/api/logout").status_code, 200)
        self.assertEqual(self.client.get("/api/me").status_code, 401)

        # 错误密码登录返回 401
        bad = self.client.post(
            "/api/login",
            json={"account": "testuser", "password": "wrongpassword"},
        )
        self.assertEqual(bad.status_code, 401)

        # 正确密码登录
        ok = self.client.post(
            "/api/login",
            json={"account": "testuser", "password": "password123"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.get_json()["user"]["nickname"], "测试玩家")

    def test_update_profile_and_change_password(self) -> None:
        self.client.post(
            "/api/register",
            json={"account": "hero01", "password": "oldpassword", "nickname": "旧名"},
        )

        # 修改资料
        upd = self.client.patch(
            "/api/me",
            json={
                "nickname": "新名",
                "rank_tier": "大都督",
                "avatar": "b11__wangsiyuan",
                "gender": "male",
            },
        )
        self.assertEqual(upd.status_code, 200)
        updated = upd.get_json()["user"]
        self.assertEqual(updated["nickname"], "新名")
        self.assertEqual(updated["rank_tier"], "大都督")
        self.assertEqual(updated["avatar"], "b11__wangsiyuan")
        self.assertEqual(updated["gender"], "male")

        # 非法性别返回 400
        bad_gender = self.client.patch("/api/me", json={"gender": "robot"})
        self.assertEqual(bad_gender.status_code, 400)

        # 原密码错误返回 401
        bad_pw = self.client.post(
            "/api/me/password",
            json={"old_password": "wrong", "new_password": "newpassword"},
        )
        self.assertEqual(bad_pw.status_code, 401)

        # 修改密码成功
        good_pw = self.client.post(
            "/api/me/password",
            json={"old_password": "oldpassword", "new_password": "newpassword"},
        )
        self.assertEqual(good_pw.status_code, 200)

        self.client.post("/api/logout")
        self.assertEqual(
            self.client.post("/api/login", json={"account": "hero01", "password": "oldpassword"}).status_code,
            401,
        )
        self.assertEqual(
            self.client.post("/api/login", json={"account": "hero01", "password": "newpassword"}).status_code,
            200,
        )

    def test_generals_players_and_room_lifecycle(self) -> None:
        # 武将目录公开可读
        gens = self.client.get("/api/generals")
        self.assertEqual(gens.status_code, 200)
        gen_ids = {g["id"] for g in gens.get_json()["generals"]}
        self.assertEqual(gen_ids, {"b11__yutianyu", "b11__wangsiyuan"})

        # 两个客户端分别注册
        c1 = self.app.test_client()
        c2 = self.app.test_client()
        c1.post(
            "/api/register",
            json={"account": "host01", "password": "password1", "nickname": "房主", "avatar": "b11__yutianyu"},
        )
        c2.post(
            "/api/register",
            json={"account": "guest02", "password": "password2", "nickname": "客人"},
        )

        # 玩家榜返回 2 人
        players = c1.get("/api/players").get_json()["players"]
        self.assertEqual(len(players), 2)

        # 房主建房（默认已准备，且沿用头像武将）
        created = c1.post("/api/rooms", json={"name": "B11练习房", "mode": "单挑", "max_players": 2})
        self.assertEqual(created.status_code, 201)
        room = created.get_json()["room"]
        room_id = room["id"]
        self.assertEqual(room["player_count"], 1)
        self.assertEqual(room["players"][0]["selected_general"], "b11__yutianyu")
        self.assertTrue(room["players"][0]["is_ready"])

        # 客人加入后未准备，房主不能开始
        joined = c2.post(f"/api/rooms/{room_id}/join")
        self.assertEqual(joined.status_code, 200)
        self.assertEqual(c1.post(f"/api/rooms/{room_id}/start").status_code, 409)

        # 客人不能直接开始（无房主权限）
        self.assertEqual(c2.post(f"/api/rooms/{room_id}/start").status_code, 409)

        # 客人选将并准备
        upd = c2.patch(
            f"/api/rooms/{room_id}/me",
            json={"selected_general": "b11__wangsiyuan", "is_ready": True},
        )
        self.assertEqual(upd.status_code, 200)

        # 房主开始对局 & 结束返回准备
        started = c1.post(f"/api/rooms/{room_id}/start")
        self.assertEqual(started.status_code, 200)
        self.assertEqual(started.get_json()["room"]["status"], "playing")

        finished = c1.post(f"/api/rooms/{room_id}/finish")
        self.assertEqual(finished.status_code, 200)
        self.assertEqual(finished.get_json()["room"]["status"], "waiting")

        # 房主离开后，房主自动转移给客人；客人再离开后房间自动销毁
        left1 = c1.post(f"/api/rooms/{room_id}/leave")
        self.assertEqual(left1.status_code, 200)
        self.assertEqual(left1.get_json()["room"]["player_count"], 1)

        left2 = c2.post(f"/api/rooms/{room_id}/leave")
        self.assertEqual(left2.status_code, 200)
        self.assertIsNone(left2.get_json()["room"])
        self.assertEqual(c1.get("/api/rooms").get_json()["rooms"], [])


if __name__ == "__main__":
    unittest.main()
