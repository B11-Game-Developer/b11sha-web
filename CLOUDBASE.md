# CloudBase 大厅

本地 Flask 版和离线 preview.html 继续独立运行。云端版使用独立的邮箱账号，不自动迁移 SQLite 用户、密码或房间。未接入真实游戏结算。

## 配置

1. 在 CloudBase 开启邮箱验证码注册与邮箱密码登录，配置邮件发送和 Web 安全域名。参阅[用户注册](https://docs.cloudbase.net/authentication-v3/method/signup)和[密码登录](https://docs.cloudbase.net/authentication-v3/method/username-login)。
2. 在同一环境的文档数据库新建 users、rooms 和 memberships 集合。禁止客户端直接读写，仅由云函数访问。建议使用独立环境，避免与其他同名集合共用。成员关系与房间在[服务端事务](https://docs.cloudbase.net/database/transaction)中更新。
3. 将 cloudfunctions/lobby 目录作为 Node.js 云函数 lobby 部署，入口 index.main，云端安装生产依赖。仅允许已登录用户调用，使用 SDK 调用上下文中的 uid。无需公网 HTTP 触发器。
4. 在仓库根目录安装依赖并构建。以下示例使用 Node.js 22，地域按实际环境填写。只使用可发布密钥，构建结果会包含此值。禁止填写 SecretKey 等服务端凭据。

```sh
npm ci
npm test
B11_ENV='环境ID' B11_REGION='ap-shanghai' B11_PUBLIC_KEY='可发布密钥' npm run build
```

将 dist/ 里面的文件部署至静态托管站点根目录。不要上传项目根目录。开发时可用 python3 -m http.server 8080 --directory dist。使用两个浏览器分别注册、登录、建房、入座、准备和退房，检查房主转移与最后一人离开后的清理。npm test 使用内存模拟数据库，不验证云端权限、邮件发送或事务冲突。

## 数据与游戏入口

- 邮箱和密码只交给认证 SDK。大厅使用公开玩家编号，云端段位只读。玩家资料与房间成员信息对已登录大厅用户可见。
- 大厅每四秒拉取房间列表，适用于小规模内测。正式扩大规模前需要分页、房间过期清理和负载验证。
- 武将资料来自 cloudfunctions/lobby/generals.json。修改 Python 图鉴后运行以下命令，并重新部署云函数与网页。

```sh
python3 -c 'from b11sha_db.generals import GENERALS; import json; print(json.dumps(GENERALS, ensure_ascii=False, indent=2))' > cloudfunctions/lobby/generals.json
```

默认开局只切换大厅状态。可在构建时指定 B11_GAME_PATH=/game/index.html，开局后房间成员可点击“进入无名杀”，链接附带 room 查询参数。游戏页面需要单独部署。房间号仅供定位，游戏服务还需验证身份、房间成员资格并实现联机协议。
