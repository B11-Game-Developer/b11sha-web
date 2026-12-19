import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { B11_ENV: env, B11_PUBLIC_KEY: accessKey, B11_REGION: region = "ap-shanghai",
  B11_GAME_PATH: gamePath = "" } = process.env;
if (!env || !accessKey) throw Error("请设置 B11_ENV 和 B11_PUBLIC_KEY（可发布密钥）");
if (gamePath && !/^\/[\w.-][\w./-]*$/.test(gamePath)) throw Error("游戏入口必须是站内路径");
mkdirSync("dist/static", { recursive: true });
for (const item of ["styles.css", "chrono-stage.js", "app.js", "assets"])
  cpSync("static/" + item, "dist/static/" + item, { recursive: true,
    filter: file => !file.endsWith("magic_academy_bg.jpg") });
await build({ entryPoints: ["cloud-entry.js"], outfile: "dist/static/cloud.js", bundle: true,
  minify: true, define: { B11_CONFIG: JSON.stringify({ cloud: { env, accessKey, region }, gamePath }) } });
const html = readFileSync("static/index.html", "utf8")
  .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-cloud="true">')
  .replace('<script src="/static/app.js"', '<script src="/static/cloud.js" defer></script>\n  <script src="/static/app.js"')
  .replace(/<p class="hint">[\s\S]*?<\/p>/, "")
  .replace("主公账号", "登录邮箱").replace(">账号 <em", ">邮箱 <em")
  .replace(/name="account" type="text"[^>]+/g, 'name="account" type="email" autocomplete="email" placeholder="name@example.com" required /')
  .replace(/id="(reg|edit)-rank"/g, 'id="$1-rank" readonly')
  .replace('placeholder="名号"', 'placeholder="名号" maxlength="32"')
  .replace(/至少 6 位字符/g, "请输入符合云端要求的密码")
  .replace('<button class="sgs-btn crimson lg full" type="submit">注册并进入', `
    <div class="grid-2">
      <label class="field"><span>邮箱验证码</span><input name="code" autocomplete="one-time-code" required></label>
      <button class="sgs-btn gold" type="button" id="send-code">发送验证码</button>
    </div>
    <small id="code-status" role="status"></small>
    <button class="sgs-btn crimson lg full" type="submit">注册并进入`)
  .replace("所有房间、座位、选将与准备状态均实时写入 SQLite 数据库。", "房间、选将与准备状态每 4 秒刷新一次。")
  .replace("实时读取 SQLite <code>users</code> 表全部注册主公。", "查看已加入大厅的主公。");
writeFileSync("dist/index.html", html);
