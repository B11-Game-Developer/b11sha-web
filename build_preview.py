#!/usr/bin/env python3
"""将当前前端与所有本地图片资源打包为单文件可离线双击预览的 preview.html。"""

from __future__ import annotations

import base64
import json
import mimetypes
from pathlib import Path

from b11sha_db.generals import GENERALS

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
OUT = ROOT / "preview.html"


def to_data_uri(path: Path) -> str:
    mime, _ = mimetypes.guess_type(path.name)
    mime = mime or "application/octet-stream"
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def build() -> None:
    html = (STATIC / "index.html").read_text(encoding="utf-8")
    css = (STATIC / "styles.css").read_text(encoding="utf-8")
    chrono_js = (STATIC / "chrono-stage.js").read_text(encoding="utf-8")
    app_js = (STATIC / "app.js").read_text(encoding="utf-8")

    # 收集 static/assets 下所有被引用的图片（跳过体积冗余的纯黑底原图）
    asset_map: dict[str, str] = {}
    for file in sorted((STATIC / "assets").rglob("*")):
        if not file.is_file() or file.name == "b11sha_logo_black.jpg":
            continue
        rel_url = "/static/" + file.relative_to(STATIC).as_posix()
        asset_map[rel_url] = to_data_uri(file)

    # 替换 CSS / HTML / JS 中的静态资源路径为 data URI
    for url, uri in asset_map.items():
        html = html.replace(f'"{url}"', f'"{uri}"').replace(f"'{url}'", f"'{uri}'")
        css = css.replace(f'"{url}"', f'"{uri}"').replace(f"({url})", f"({uri})")
        app_js = app_js.replace(f'"{url}"', f'"{uri}"')
        chrono_js = chrono_js.replace(f'"{url}"', f'"{uri}"')

    # 处理 chrono-stage.js 中动态拼接的卡牌路径 CARD_ASSET_BASE + spec.file
    cards_dict = {
        k.removeprefix("/static/assets/cards/"): v
        for k, v in asset_map.items()
        if k.startswith("/static/assets/cards/")
    }
    chrono_js = chrono_js.replace(
        'const CARD_ASSET_BASE = "/static/assets/cards/";',
        f"const CARD_DATA_URIS = {json.dumps(cards_dict, ensure_ascii=False)};",
    )
    chrono_js = chrono_js.replace(
        "frontImg.src = CARD_ASSET_BASE + spec.file;",
        "frontImg.src = CARD_DATA_URIS[spec.file];",
    )
    chrono_js = chrono_js.replace(
        "backImg.src = `${CARD_ASSET_BASE}card-back.png`;",
        'backImg.src = CARD_DATA_URIS["card-back.png"];',
    )

    # 准备离线演示用武将列表（图片替换为 data URI）
    generals_inline = []
    for g in GENERALS:
        gc = dict(g)
        gc["image"] = asset_map.get(gc["image"], gc["image"])
        generals_inline.append(gc)

    # 注入轻量级离线 mock fetch（双击 preview.html 时无需启动 Flask 也能体验完整流程）
    mock_js = f"""
(() => {{
  const GENERALS = {json.dumps(generals_inline, ensure_ascii=False)};
  const nowIso = () => new Date().toISOString();
  const users = [
    {{ id: 1, account: "wangsiyuan", nickname: "王思远", rank_tier: "大将", avatar: "b11__wangsiyuan", gender: "male", created_at: "2026-12-18T00:00:00.000Z", updated_at: nowIso() }},
    {{ id: 2, account: "yutianyu", nickname: "于天雨", rank_tier: "枭雄", avatar: "b11__yutianyu", gender: "female", created_at: "2026-12-18T00:00:00.000Z", updated_at: nowIso() }},
  ];
  let nextUserId = 3;
  let currentUserId = 1; // 离线预览默认已登录演示账号，点击任意位置即可直接触发齿轮转场进大厅
  let rooms = [
    {{
      id: 1, name: "B11 演武示例房", mode: "身份局", host_id: 2, max_players: 5, status: "waiting", created_at: nowIso(),
      players: [{{ user_id: 2, account: "yutianyu", nickname: "于天雨", rank_tier: "枭雄", avatar: "b11__yutianyu", gender: "female", selected_general: "b11__yutianyu", is_ready: true, joined_at: nowIso() }}],
    }},
  ];
  let nextRoomId = 2;

  const jsonRes = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), {{ status, headers: {{ "Content-Type": "application/json" }} }}));
  const me = () => users.find((u) => u.id === currentUserId) || null;
  const fmtRoom = (r) => ({{ ...r, player_count: r.players.length }});

  window.fetch = async (url, opts = {{}}) => {{
    const path = String(url);
    const method = (opts.method || "GET").toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {{}};

    if (path === "/api/generals") return jsonRes({{ generals: GENERALS }});
    if (path === "/api/me" && method === "GET") {{
      const u = me();
      return u ? jsonRes({{ user: u }}) : jsonRes({{ error: "未登录" }}, 401);
    }}
    if (path === "/api/login" && method === "POST") {{
      const acc = String(body.account || "").trim().toLowerCase();
      let u = users.find((x) => x.account.toLowerCase() === acc);
      if (!u) return jsonRes({{ error: "离线预览账号请使用 wangsiyuan 或 yutianyu（任意密码）" }}, 401);
      currentUserId = u.id;
      return jsonRes({{ user: u }});
    }}
    if (path === "/api/register" && method === "POST") {{
      const acc = String(body.account || "").trim();
      const nick = String(body.nickname || "").trim();
      if (acc.length < 3 || !nick) return jsonRes({{ error: "账号至少 3 位且昵称不能为空" }}, 400);
      const u = {{ id: nextUserId++, account: acc, nickname: nick, rank_tier: body.rank_tier || "未定级", avatar: body.avatar || "b11__wangsiyuan", gender: body.gender || "unknown", created_at: nowIso(), updated_at: nowIso() }};
      users.push(u);
      currentUserId = u.id;
      return jsonRes({{ user: u }}, 201);
    }}
    if (path === "/api/logout" && method === "POST") {{
      currentUserId = null;
      return jsonRes({{ ok: true }});
    }}
    if (path === "/api/me" && method === "PATCH") {{
      const u = me();
      if (!u) return jsonRes({{ error: "请先登录" }}, 401);
      ["nickname", "rank_tier", "avatar", "gender"].forEach((k) => {{ if (body[k] !== undefined) u[k] = body[k]; }});
      u.updated_at = nowIso();
      return jsonRes({{ user: u }});
    }}
    if (path === "/api/me/password" && method === "POST") return jsonRes({{ ok: true }});
    if (path === "/api/players") return jsonRes({{ players: users }});
    if (path === "/api/rooms" && method === "GET") {{
      const my = rooms.find((r) => r.players.some((p) => p.user_id === currentUserId));
      return jsonRes({{ rooms: rooms.map(fmtRoom), my_room_id: my ? my.id : null }});
    }}
    if (path === "/api/rooms" && method === "POST") {{
      const u = me();
      if (!u) return jsonRes({{ error: "请先登录" }}, 401);
      const r = {{
        id: nextRoomId++, name: String(body.name || "预览房间").trim(), mode: body.mode || "身份局",
        host_id: u.id, max_players: Number(body.max_players) || 5, status: "waiting", created_at: nowIso(),
        players: [{{ user_id: u.id, account: u.account, nickname: u.nickname, rank_tier: u.rank_tier, avatar: u.avatar, gender: u.gender, selected_general: u.avatar || "b11__wangsiyuan", is_ready: true, joined_at: nowIso() }}],
      }};
      rooms.unshift(r);
      return jsonRes({{ room: fmtRoom(r) }}, 201);
    }}
    const m = path.match(/^\\/api\\/rooms\\/(\\d+)\\/(join|leave|me|start|finish)$/);
    if (m) {{
      const rid = Number(m[1]);
      const act = m[2];
      const u = me();
      const r = rooms.find((x) => x.id === rid);
      if (!r || !u) return jsonRes({{ error: "房间不存在或未登录" }}, 404);
      if (act === "join" && !r.players.some((p) => p.user_id === u.id)) {{
        r.players.push({{ user_id: u.id, account: u.account, nickname: u.nickname, rank_tier: u.rank_tier, avatar: u.avatar, gender: u.gender, selected_general: "b11__wangsiyuan", is_ready: false, joined_at: nowIso() }});
      }} else if (act === "leave") {{
        r.players = r.players.filter((p) => p.user_id !== u.id);
        if (!r.players.length) {{ rooms = rooms.filter((x) => x.id !== rid); return jsonRes({{ room: null }}); }}
        if (r.host_id === u.id) r.host_id = r.players[0].user_id;
      }} else if (act === "me") {{
        const p = r.players.find((x) => x.user_id === u.id);
        if (p) {{
          if (body.selected_general !== undefined) p.selected_general = body.selected_general;
          if (body.is_ready !== undefined) p.is_ready = Boolean(body.is_ready);
        }}
      }} else if (act === "start") {{
        r.status = "playing";
      }} else if (act === "finish") {{
        r.status = "waiting";
      }}
      return jsonRes({{ room: fmtRoom(r) }});
    }}
    return jsonRes({{ error: "离线预览不支持该接口" }}, 404);
  }};
}})();
"""

    # 内联 CSS 与 JS
    html = html.replace('<link rel="stylesheet" href="/static/styles.css" />', f"<style>\n{css}\n</style>")
    html = html.replace(
        '<script src="/static/chrono-stage.js" defer></script>\n  <script src="/static/app.js" defer></script>',
        f"<script>\n{mock_js}\n{chrono_js}\n{app_js}\n</script>",
    )

    OUT.write_text(html, encoding="utf-8")
    print(f"Generated {OUT} ({OUT.stat().st_size / (1024 * 1024):.2f} MB), embedded {len(asset_map)} assets")


if __name__ == "__main__":
    build()
