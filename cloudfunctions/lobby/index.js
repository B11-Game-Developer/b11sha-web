const cloudbase = require("@cloudbase/node-sdk");
const { createHash } = require("node:crypto");
const { lobby, LobbyError } = require("./service");
const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV });

exports.main = async (event) => {
  const { uid } = app.auth().getUserInfo();
  if (!uid) return { error: "请先登录" };
  // Keep authentication IDs and emails out of public player profiles.
  const id = createHash("sha256").update(uid).digest("hex").slice(0, 24);
  try {
    return await lobby(app.database(), id, event);
  } catch (err) {
    if (err instanceof LobbyError) return { error: err.message };
    console.error("Lobby operation failed", err.code || err.name);
    return { error: "大厅服务暂不可用，请稍后重试" };
  }
};
