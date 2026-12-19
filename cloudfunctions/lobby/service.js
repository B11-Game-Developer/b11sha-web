const { randomBytes } = require("node:crypto");
const generals = require("./generals.json");
class LobbyError extends Error {}
function check(condition, message) {
  if (!condition) throw new LobbyError(message);
}
function field(value, max, label, optional = false) {
  check(typeof value === "string" && (optional || value.trim()) && value.length <= max, label + "格式有误");
  return value.trim();
}
function profile(id, input, old, now) {
  const gender = input.gender ?? old?.gender ?? "unknown";
  check(["male", "female", "other", "unknown"].includes(gender), "性别格式有误");
  return {
    id, account: "B11-" + id.slice(0, 10),
    nickname: field(input.nickname ?? old?.nickname ?? "主公" + id.slice(0, 6), 32, "昵称"),
    avatar: field(input.avatar ?? old?.avatar ?? "", 512, "头像", true),
    gender, rank_tier: old?.rank_tier ?? "未定级",
    created_at: old?.created_at ?? now, updated_at: now,
  };
}
async function read(ref) {
  const { data } = await ref.get();
  const doc = Array.isArray(data) ? data[0] : data;
  if (!doc) return null;
  const { _id, ...value } = doc;
  return value;
}
async function list(db, collection) {
  const results = [];
  for (;;) {
    const { data } = await db.collection(collection).orderBy("_id", "asc")
      .skip(results.length).limit(100).get();
    results.push(...data.map(({ _id, ...item }) => item));
    if (data.length < 100) return results;
  }
}
function seat(user, ready) {
  const { id, account, nickname, gender, rank_tier, avatar } = user;
  return { user_id: id, account, nickname, gender, rank_tier, avatar,
    is_ready: ready, selected_general: "" };
}
async function lobby(db, id, { path, method = "GET", body = {} }) {
  const route = method + " " + path;
  if (route === "GET /api/players") return { players: await list(db, "users") };
  if (route === "GET /api/rooms") {
    const rooms = await list(db, "rooms");
    const mine = rooms.find(r => r.players.some(p => p.user_id === id));
    return { rooms, my_room_id: mine?.id ?? null };
  }
  const now = new Date().toISOString();
  return db.runTransaction(async tx => {
    const users = tx.collection("users").doc(id);
    const user = await read(users);
    const membership = tx.collection("memberships").doc(id);
    const rooms = tx.collection("rooms");
    if (["POST /api/profile", "GET /api/me", "PATCH /api/me"].includes(route)) {
      if (user && method !== "PATCH") return { user };
      const next = profile(id, body, user, now);
      const member = await read(membership);
      if (member) {
        const ref = rooms.doc(member.room);
        const room = await read(ref);
        if (room) {
          const player = room.players.find(p => p.user_id === id);
          if (player) Object.assign(player, seat(next, player.is_ready), { selected_general: player.selected_general });
          await ref.set(room);
        }
      }
      await users.set(next);
      return { user: next };
    }
    check(user, "请先登录");
    const member = await read(membership);
    const create = route === "POST /api/rooms";
    const match = /^\/api\/rooms\/([a-f0-9]{12})\/(join|leave|me|start|finish)$/.exec(path);
    check(create || (match && method === (match[2] === "me" ? "PATCH" : "POST")), "未知操作");
    const action = create ? "create" : match[2];
    const key = create ? randomBytes(6).toString("hex") : match[1];
    const ref = rooms.doc(key);
    let room = await read(ref);
    if (create) {
      const max = Number(body.max_players);
      check(!room, "请重试");
      check(Number.isInteger(max) && max >= 2 && max <= 8, "人数需为 2 至 8");
      check(["身份局", "国战", "单挑", "欢乐成双"].includes(body.mode), "未知模式");
      room = { id: key, name: field(body.name, 32, "房间名"), host_id: id,
        mode: body.mode, max_players: max, players: [], created_at: now, status: "waiting" };
    }
    check(room, "房间不存在");
    const me = room.players.find(p => p.user_id === id);
    if (create || action === "join") {
      check(!member && !me, "请先退出当前房间");
      check(room.status === "waiting" && room.players.length < room.max_players, "房间已满或已开始");
      room.players.push({ ...seat(user, create), joined_at: now });
      await membership.set({ room: key });
    } else {
      check(me && member?.room === key, "你不在该房间");
      if (action === "leave") {
        room.players = room.players.filter(p => p !== me);
        await membership.remove();
        if (!room.players.length) {
          await ref.remove();
          return { room: null };
        }
        if (id === room.host_id) room.host_id = room.players[0].user_id;
      } else if (action === "me") {
        check(room.status === "waiting", "对局已开始");
        if ("selected_general" in body) {
          check(body.selected_general === "" || generals.some(g => g.id === body.selected_general), "未知武将");
          me.selected_general = body.selected_general;
        }
        if ("is_ready" in body) {
          check(typeof body.is_ready === "boolean", "准备状态无效");
          me.is_ready = body.is_ready;
        }
      } else {
        check(id === room.host_id, "仅房主可以操作");
        if (action === "start") {
          check(room.players.every(p => p.is_ready), "尚有玩家未准备");
          room.status = "playing";
        } else {
          room.status = "waiting";
          room.players.forEach(p => { p.is_ready = p.user_id === id; });
        }
      }
    }
    room.player_count = room.players.length;
    await ref.set(room);
    return { room };
  });
}
module.exports = { lobby, LobbyError };
