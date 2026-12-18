#!/usr/bin/env python3
"""初始化 b11sha SQLite 数据库（可选写入示例数据）。"""

from __future__ import annotations

import argparse
from pathlib import Path

from b11sha_db import Gender, UserAlreadyExistsError, UserRepository

SAMPLE_USERS = [
    {
        "account": "yutianyu",
        "password": "ChangeMe123!",
        "nickname": "于天雨",
        "rank_tier": "枭雄",
        "avatar": "b11__yutianyu",
        "gender": Gender.FEMALE,
    },
    {
        "account": "wangsiyuan",
        "password": "ChangeMe123!",
        "nickname": "王思远",
        "rank_tier": "大将",
        "avatar": "b11__wangsiyuan",
        "gender": Gender.MALE,
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description="初始化 b11sha 用户数据库")
    parser.add_argument(
        "--db",
        type=Path,
        default=Path("data/b11sha.db"),
        help="SQLite 数据库文件路径（默认: data/b11sha.db）",
    )
    parser.add_argument(
        "--seed",
        action="store_true",
        help="写入示例测试用户（已存在则跳过）",
    )
    args = parser.parse_args()

    with UserRepository(args.db) as repo:
        repo.init_db()
        print(f"数据库已初始化: {args.db.resolve()}")

        if args.seed:
            inserted = 0
            for item in SAMPLE_USERS:
                try:
                    repo.create_user(**item)
                    inserted += 1
                except UserAlreadyExistsError:
                    pass
            print(f"示例数据写入完成（新增 {inserted} 条，已存在自动跳过）")


if __name__ == "__main__":
    main()
