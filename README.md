# B11杀 · 网页大厅

玩家可以在这里切换动态封面、登录、查看武将图鉴、创建房间、预选武将和准备入座。点击封面右侧的「换将」即可切换主题。于天雨的封面搭配樱色书法、鸟居与落樱，王思远的封面保留金色书法、天文钟与飞牌。

**当前进度**　大厅能管理房间和准备状态。点击「开始」会将房间切换到 `playing`，尚未接入无名杀的实时对局、身份校验和战绩回传。

## 选择运行方式

| 想做什么 | 入口 | 账号与数据 |
| --- | --- | --- |
| 直接看效果 | 下载 [preview.html](preview.html) 后用浏览器打开 | 模拟账号，刷新后重置玩家和房间 |
| 本地开发或双人测试 | [启动 Flask](#本地运行) | 用户名和密码，数据保存在 SQLite |
| 部署云端大厅 | [CloudBase 部署指南](CLOUDBASE.md) | 邮箱验证码注册、邮箱密码登录，资料和房间保存在云数据库 |

三种方式的数据彼此独立。CloudBase 版不会自动导入 SQLite 的账号、密码或房间。云端适配已经提供构建脚本和云函数，真实环境仍需配置和联调。

### 离线预览

下载完整的 `preview.html`，无需安装依赖。点击「登录」，输入 `yutianyu` 或 `wangsiyuan`，密码任填。离线版无法让两台设备加入同一间房。直接打开 `static/index.html` 会缺少服务端接口和资源路径。

## 本地运行

以下命令适用于 macOS 或 Linux，建议使用 Python 3.11 或更高版本。已有仓库时从创建虚拟环境开始。

```sh
git clone https://github.com/B11-Game-Developer/b11sha-web.git
cd b11sha-web
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python init_db.py --db data/b11sha.db --seed
python app.py
```

打开 [本地大厅](http://127.0.0.1:5000)，用 `yutianyu` 或 `wangsiyuan` 登录，示例密码均为 `ChangeMe123!`。只想使用自己注册的账号时，跳过 `init_db.py` 即可，应用启动时会自动建表。示例账号只供本地测试。

| 环境变量 | 默认值 | 用途 |
| --- | --- | --- |
| `B11SHA_DB_PATH` | `data/b11sha.db` | SQLite 文件，写入示例数据时让 `--db` 指向同一路径 |
| `B11SHA_SECRET_KEY` | 启动时随机生成 | Flask 会话签名，未固定时重启会使原登录状态失效 |
| `B11SHA_HOST` | `127.0.0.1` | 监听地址 |
| `B11SHA_PORT` | `5000` | 监听端口 |

### 验证双人房间

1. 用普通窗口和隐私窗口分别登录两个账号，避免共用会话。
2. 玩家 A 创建房间，玩家 B 加入。首页和房间页每 4 秒刷新一次，也可手动刷新。
3. 玩家 B 选择武将并准备。确认全员准备后，房主可以开始演练，再点击「鸣金收兵」回到等待状态。
4. 玩家 A 先离开，确认房主转移给 B。玩家 B 离开后，空房间应从列表消失。

## CloudBase 与无名杀

云端版共用同一套大厅界面。`cloud-entry.js` 将注册、登录和改密交给 CloudBase 认证 SDK，将资料和房间操作转发给 `lobby` 云函数。云函数根据调用上下文识别玩家，云端段位只读。

1. 开启邮箱认证，配置 Web 安全域名，创建下表中的三个文档集合。客户端不直接读写集合。
2. 部署 [lobby 云函数](cloudfunctions/lobby)，入口为 `index.main`，在云端安装生产依赖。
3. 在仓库根目录用 Node.js 22 构建，按实际环境替换参数。

```sh
npm ci
B11_ENV='环境ID' B11_REGION='ap-shanghai' B11_PUBLIC_KEY='可发布密钥' npm run build
```

将 `dist/` **目录内的文件**发布到静态站点根目录。构建配置会进入浏览器，只能填可发布密钥。具体步骤和验证方法见 [CLOUDBASE.md](CLOUDBASE.md)。

如果已单独部署无名杀页面，可在构建时增加 `B11_GAME_PATH=/game/index.html`。房间开始后，成员可点击「进入无名杀」，跳转到 `/game/index.html?room=<房间号>`。房间号只用于定位，游戏服务还需独立验证身份和入房资格。未配置路径时只提供大厅演练。

### 数据如何存储

| 业务 | SQLite 表 | CloudBase 集合 |
| --- | --- | --- |
| 玩家 | `users` 保存账号、密码哈希和资料 | `users` 保存公开编号和资料，认证服务管理邮箱和密码 |
| 房间 | `rooms` 保存房主、模式、人数上限和状态 | `rooms` 还内嵌 `players` 数组，保存座位、预选武将与准备状态 |
| 玩家所在房间 | `room_players` 记录成员及其座位信息 | `memberships` 以玩家标识查找房间，和房间成员变更在同一事务内更新 |

本地数据库结构见 [schema.sql](schema.sql)，云端业务逻辑见 [service.js](cloudfunctions/lobby/service.js)。

## 开发与验证

| 位置 | 维护内容 |
| --- | --- |
| [static/index.html](static/index.html)、[styles.css](static/styles.css) | 页面结构、主题样式和响应式布局 |
| [static/chrono-stage.js](static/chrono-stage.js)、[static/assets](static/assets) | 角色立绘、场景、落樱和时钟动画 |
| [static/app.js](static/app.js) | 登录、资料、图鉴、房间交互和轮询 |
| [app.py](app.py)、[b11sha_db](b11sha_db) | Flask 路由、模型、SQLite 访问和本地图鉴 |
| [build-cloud.mjs](build-cloud.mjs)、[cloud-entry.js](cloud-entry.js) | 云端网页构建、认证和调用适配 |
| [build_preview.py](build_preview.py) | 内联图片、样式、脚本和模拟接口，生成离线 HTML |

修改前端后，请重新生成并一起提交 `preview.html`。修改图鉴后，按[同步步骤](CLOUDBASE.md#数据与游戏入口)更新云端 JSON，再重新构建网页和部署云函数。

```sh
python3 build_preview.py
python3 -m unittest discover -s tests -v
npm test
```

Python 测试覆盖本地数据库和 HTTP 接口。Node.js 测试通过内存模拟数据库验证云函数业务逻辑，真实邮件投递、权限和并发事务仍需在云端验证。

## Flask 接口参考

以下是本地 HTTP 路由。云端版通过 SDK 调用云函数，无需另行公开这些 HTTP 路径。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | 返回前端登录/资料页面 |
| `GET` | `/api/me` | 获取当前登录用户信息（未登录返回 `401`） |
| `POST` | `/api/register` | 注册新账号并自动登录 |
| `POST` | `/api/login` | 账号密码登录（写入 `HttpOnly` Session Cookie） |
| `POST` | `/api/logout` | 退出登录 |
| `PATCH` | `/api/me` | 修改当前用户的名称、段位、头像、性别 |
| `POST` | `/api/me/password` | 修改当前用户密码 |
| `GET` | `/api/generals` | 获取 `b11sha-diy` 武将目录与技能描述 |
| `GET` | `/api/players` | 获取注册玩家榜（不含密码哈希） |
| `GET` | `/api/rooms` | 获取房间列表与当前所在房间 ID |
| `POST` | `/api/rooms` | 创建房间并自动入座成为房主 |
| `POST` | `/api/rooms/<id>/join` | 加入等待中的房间 |
| `POST` | `/api/rooms/<id>/leave` | 离开房间（自动转移房主或销毁空房） |
| `PATCH` | `/api/rooms/<id>/me` | 更新房间内预选武将或准备状态 |
| `POST` | `/api/rooms/<id>/start` | 全员准备后，房主将房间设为 `playing` |
| `POST` | `/api/rooms/<id>/finish` | 房主将房间恢复为 `waiting` |

<details>
<summary>SQLite 用户表字段</summary>

| 字段 | 类型 | 约束 / 默认值 | 说明 |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | 用户主键 |
| `account` | `TEXT` | `NOT NULL UNIQUE COLLATE NOCASE` | 账号（3-32 位，不区分大小写去重） |
| `password_hash` | `TEXT` | `NOT NULL` | `scrypt` 加盐密码哈希（不存明文） |
| `nickname` | `TEXT` | `NOT NULL` | 名称 / 昵称（1-32 字符） |
| `rank_tier` | `TEXT` | `NOT NULL DEFAULT '未定级'` | 段位（1-32 字符，可按项目自定义） |
| `avatar` | `TEXT` | `NOT NULL DEFAULT ''` | 头像标识、相对路径或 URL（如 `b11__yutianyu`） |
| `gender` | `TEXT` | `NOT NULL DEFAULT 'unknown'` | 性别：`male` / `female` / `other` / `unknown` |
| `created_at` | `TEXT` | UTC ISO-8601 | 创建时间 |
| `updated_at` | `TEXT` | UTC ISO-8601（触发器自动刷新） | 更新时间 |

</details>
