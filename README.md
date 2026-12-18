# b11sha-web

面向 `b11sha` 的用户系统与三国杀十周年风格网页大厅：SQLite 3 数据库 + Python 数据访问层 + Flask 登录/房间后端 + 动态封面与联机大厅前端（附离线单文件 `preview.html`）。

## 目录结构

```text
b11sha-db/
├── schema.sql               # SQLite 建表脚本（含约束、索引、updated_at 触发器）
├── init_db.py               # 数据库初始化 CLI（支持 --seed 写入示例数据）
├── app.py                   # Flask 后端（提供页面与 /api/* 接口）
├── requirements.txt         # Web 依赖（flask>=3.0）
├── b11sha_db/
│   ├── __init__.py          # 统一导出
│   ├── models.py            # User 数据模型、Gender 枚举、自定义异常
│   ├── security.py          # scrypt 加盐密码哈希与常量时间校验
│   └── repository.py        # UserRepository 增删改查与登录校验
├── static/
│   ├── index.html           # 登录 / 注册 / 个人资料页面
│   ├── styles.css           # 页面样式
│   └── app.js               # 前端交互逻辑（fetch 调用后端接口）
└── tests/
    ├── test_repository.py   # 数据库层单元测试
    └── test_api.py          # HTTP 接口单元测试
```

## 表结构（`users`）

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

## HTTP 接口一览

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
| `POST` | `/api/rooms/<id>/start` | 房主开始对局（需全员准备） |
| `POST` | `/api/rooms/<id>/finish` | 房主结束对局并返回准备阶段 |

## 快速开始

### 1. 初始化数据库（可选写入示例账号）

```bash
cd /home/yxm/b11sha-db
python3 init_db.py --db data/b11sha.db --seed
```

示例账号：`yutianyu` / `wangsiyuan`，密码均为 `ChangeMe123!`。

### 2. 启动前后端服务

```bash
cd /home/yxm/b11sha-db
python3 app.py
```

浏览器打开：`http://127.0.0.1:5000`

可选环境变量：
- `B11SHA_DB_PATH`：自定义 SQLite 文件路径（默认 `data/b11sha.db`）
- `B11SHA_SECRET_KEY`：Session 签名密钥（正式部署务必固定设置，否则每次重启会重新随机生成导致已有登录态失效）
- `B11SHA_HOST` / `B11SHA_PORT`：监听地址与端口（默认 `127.0.0.1:5000`）

### 3. 离线单文件预览

仓库内已附带 [preview.html](preview.html)，下载后可直接双击浏览器离线预览封面动态、齿轮转场与大厅交互。修改前端后可重新打包：

```bash
python3 build_preview.py
```

### 4. 运行测试

```bash
python3 -m unittest discover -s tests -v
```
