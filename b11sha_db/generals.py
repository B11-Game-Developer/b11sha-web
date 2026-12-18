from __future__ import annotations

from typing import Any

# 与 B11-Game-Developer/b11sha-diy 仓库 pkg/generals 与 pkg/skills 保持一致
GENERALS: list[dict[str, Any]] = [
    {
        "id": "b11__yutianyu",
        "code": "B11.001",
        "name": "于天雨",
        "title": "身先士卒",
        "kingdom": "god",
        "kingdom_label": "神",
        "gender": "female",
        "gender_label": "女",
        "hp": 1,
        "max_hp": 6,
        "designer": "WT.camellia",
        "image": "/static/assets/generals/b11__yutianyu.jpg",
        "skills": [
            {
                "id": "b11_nianqing",
                "name": "年轻",
                "description": "锁定技，你的手牌上限+1，你的第一个出牌阶段开始前，不会受到伤害或流失体力。",
            },
            {
                "id": "b11_shangfen",
                "name": "上分",
                "description": "出牌阶段，若你的“农”标记数不大于3，你可以获得一个“农”，然后摸两张牌。若你于一回合内发动过此技能且未对其他角色使用牌，则你本回合手牌上限为7且下回合使用“杀”无次数限制。",
            },
            {
                "id": "b11_jiezhi",
                "name": "节制",
                "description": "结束阶段，你可以失去一点体力上限，移去两倍数量的“农”并回复一点体力。",
            },
            {
                "id": "b11_jienong",
                "name": "戒农",
                "description": "锁定技，当你即将受到令你进入濒死状态的伤害时，你防止此伤害并获得一个“农”，当你拥有5个“农”时，立即死亡。",
            },
        ],
    },
    {
        "id": "b11__wangsiyuan",
        "code": "B11.006",
        "name": "王思远",
        "title": "智谋绝代",
        "kingdom": "qun",
        "kingdom_label": "群",
        "gender": "male",
        "gender_label": "男",
        "hp": 4,
        "max_hp": 4,
        "designer": "WT.camellia",
        "image": "/static/assets/generals/b11__wangsiyuan.jpg",
        "skills": [
            {
                "id": "b11_fuqing",
                "name": "浮倾",
                "description": "每回合限3次，你受到一点伤害时可以选择一项：1.摸x+2张牌。2.摸1张牌。（x为你本局游戏选择2的次数且最多为3）",
            },
            {
                "id": "b11_sichen",
                "name": "司辰",
                "description": "你可以放弃摸牌阶段并进行一次“闪电”判定。若未因此受到伤害，你可重复此流程。（至多进行四次判定）。锁定技，你受到的雷电伤害-1。锁定技，每次判定“闪电”后均能摸1张牌。",
            },
        ],
    },
]

GENERAL_IDS: set[str] = {g["id"] for g in GENERALS}
