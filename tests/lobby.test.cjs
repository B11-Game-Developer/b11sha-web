const test = require("node:test");
const assert = require("node:assert/strict");
const { lobby } = require("../cloudfunctions/lobby/service");

function fixture() {
  const records = new Map();
  const db = {
    runTransaction: callback => callback(db),
    collection(name) {
      return {
        doc(id) {
          const key = name + "/" + id;
          return {
            get: async () => ({ data: structuredClone(records.get(key) ?? null) }),
            set: async data => records.set(key, structuredClone(data)),
            remove: async () => records.delete(key),
          };
        },
        orderBy() { return this; },
        skip() { return this; },
        limit() { return this; },
        get: async () => ({ data: Array.from(records).filter(([k]) => k.startsWith(name + "/")).map(([,v]) => v) }),
      };
    },
  };
  return (id, route, body) => {
    const [method, path] = route.split(" ");
    return lobby(db, id, { method, path: "/api/" + path, body });
  };
}
const options = { name: "樱花", mode: "身份局", max_players: "2" };
test("profile is bound to caller and excludes credentials and rank overrides", async () => {
  const call = fixture();
  const { user } = await call("a", "POST profile", { id:"b", nickname:"甲", rank_tier:"王", password:"bad", email:"bad" });
  assert.equal(user.id, "a");
  assert.equal(user.rank_tier, "未定级");
  assert.equal(user.email, undefined);
  assert.equal(user.password, undefined);
  await call("a", "POST profile", { nickname:"乙" });
  assert.equal((await call("a", "GET me")).user.nickname, "甲");
});
test("membership, capacity, host, general, readiness and room lifecycle", async () => {
  const call = fixture();
  for (const id of ["a","b","c"]) await call(id, "GET me");
  const { room } = await call("a", "POST rooms", options);
  const route = "rooms/" + room.id + "/";
  await call("b", "POST " + route + "join");
  await assert.rejects(call("c", "POST " + route + "join"), /已满/);
  await assert.rejects(call("b", "POST rooms", options), /先退出/);
  await assert.rejects(call("b", "POST " + route + "start"), /房主/);
  await assert.rejects(call("a", "POST " + route + "start"), /未准备/);
  await assert.rejects(call("b", "PATCH " + route + "me", { selected_general:"bad" }), /未知武将/);
  await call("b", "PATCH " + route + "me", { selected_general:"b11__yutianyu", is_ready:true });
  await call("b", "PATCH me", { nickname:"乙" });
  const { room: active } = await call("a", "POST " + route + "start");
  assert.equal(active.status, "playing");
  assert.equal(active.players[1].selected_general, "b11__yutianyu");
  assert.equal(active.players[1].nickname, "乙");
  await call("a", "POST " + route + "finish");
  const { room: next } = await call("a", "POST " + route + "leave");
  assert.equal(next.host_id, "b");
  assert.equal(next.players[0].is_ready, false);
  await call("b", "POST " + route + "leave");
  assert.deepEqual((await call("a", "GET rooms")).rooms, []);
});
