import cloudbase from "@cloudbase/js-sdk";
import generals from "./cloudfunctions/lobby/generals.json";

const app = cloudbase.init(B11_CONFIG.cloud);
const auth = app.auth;
const form = document.querySelector("#register-form");
const send = document.querySelector("#send-code");
let pending;

async function checked(request) {
  const { data, error } = await request;
  if (error) throw new Error(error.message || "身份验证失败");
  return data;
}
send.onclick = async () => {
  if (!form.account.reportValidity() || !form.password.reportValidity()) return;
  const email = form.account.value.trim();
  const password = form.password.value;
  const status = document.getElementById("code-status");
  send.disabled = true;
  try {
    const { verifyOtp } = await checked(auth.signUp({ email, password }));
    pending = { email, password, verifyOtp };
    status.textContent = "验证码已发送，请查收邮件。";
    form.code.focus();
    setTimeout(() => { send.disabled = false; }, 60000);
  } catch (e) {
    status.textContent = e.message;
    send.disabled = false;
  }
};
async function call(path, method, body = {}) {
  const { result } = await app.callFunction({ name: "lobby", data: { path, method, body } });
  if (!result || result.error) throw new Error(result?.error || "大厅服务未响应");
  return result;
}
async function api(path, options) {
  const method = options.method || "GET";
  const body = JSON.parse(options.body || "{}");
  switch (path) {
    case "/api/generals": return { generals };
    case "/api/register": {
      if (!form.reportValidity()) throw new Error("请补全注册信息");
      if (!pending || body.account.trim() !== pending.email || body.password !== pending.password)
        throw new Error("请先为当前邮箱和密码获取验证码");
      await checked(pending.verifyOtp({ token: body.code.trim() }));
      pending = null;
      const { nickname, avatar, gender } = body;
      return call("/api/profile", "POST", { nickname, avatar, gender });
    }
    case "/api/login":
      await checked(auth.signInWithPassword({ email: body.account.trim(), password: body.password }));
      return call("/api/me", "GET");
    case "/api/logout":
      await auth.signOut();
      return {};
    case "/api/me/password":
      await checked(auth.resetPasswordForOld(body));
      return {};
    case "/api/me":
      if (method === "GET" && !(await checked(auth.getSession()))?.user) throw new Error("请先登录");
      break;
  }
  return call(path, method, body);
}
window.B11Cloud = { api, gamePath: B11_CONFIG.gamePath };
