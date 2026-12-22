# Fanout

[English](README.md) | 简体中文

一个自托管的社交媒体定时发布工具，运行在你自己的 Cloudflare 账号上，免费套餐即可。一篇帖子写一次，就能发到 Bluesky、X、LinkedIn（个人主页和公司主页）、Threads、Instagram（通过 Instagram 登录或 Facebook Business）、Facebook（主页和商务主页）和 TikTok 上的多个账号。可以在管理后台操作，也可以让 AI 助手通过 MCP 操作。

[Postiz](https://postiz.com) 和 [TryPost](https://trypost.it) 的轻量替代品：不需要服务器、Docker，也不需要自己运维数据库。

**观看 2.5 分钟的视频：** Claude 发帖到三个账号，却从未看到任何密码。

[![在 YouTube 上观看 Fanout 视频](https://img.youtube.com/vi/R7QYojIhYo0/hqdefault.jpg)](https://www.youtube.com/watch?v=R7QYojIhYo0)

## 部署

### 简单部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/fanout)

这个按钮会把本仓库 fork 到你的 GitHub 账号，并部署到你的 Cloudflare 账号。任何账号都能用，不需要填写任何内容。这个版本**只能发文字**：上传和通知邮件是关闭的，管理后台会提示。之后想开启，改用导入部署。

### 导入部署（上传和邮件）

1. 先完成你想要的功能对应的前置步骤：

   | 你想要 | 前置步骤 | 部署命令 |
   |---|---|---|
   | 上传（图片和视频） | 启用 **R2 Object Storage**。10 GB 以内免费，但 Cloudflare 要求绑定付款方式 | `npx wrangler deploy --env r2` |
   | 上传和通知邮件 | 再把一个域名接入 **Email Service** | `npx wrangler deploy --env r2andemail` |

2. 在 Cloudflare 中打开 **Workers & Pages › Create › Import a repository**，选择你 fork 的本仓库，并填写表中的部署命令。
   如果已经用按钮部署过，就在 **Workers & Pages › fanout › Settings › Builds** 中修改部署命令，然后重新构建。

Instagram 和 TikTok 每篇帖子都需要文件，所以需要上传功能。已存储的媒体达到 1 GB 时 Fanout 会拒绝上传（用 `MEDIA_STORAGE_LIMIT_GB` 修改），媒体发布后会被删除。

### 部署之后

打开你的 Fanout 网址。配置完成之前，它会显示一个设置页面，列出还缺什么。在 **Workers & Pages › fanout › Settings › Variables and Secrets** 下添加：

| 名称 | 说明 |
|---|---|
| `ALLOWED_EMAILS` | 允许登录的邮箱，用逗号分隔 |
| `ENCRYPTION_KEY`（**Type: Secret**） | 至少 32 个随机字符。设置页面会帮你生成。请妥善保管：更换它意味着要重新连接每个账号 |
| `AUTH_GITHUB_ID` 和 `AUTH_GITHUB_SECRET`（**Secret**），或 `AUTH_GOOGLE_ID` 和 `AUTH_GOOGLE_SECRET`（**Secret**） | GitHub 或 Google 登录应用。设置页面会给出步骤和你的回调网址 |
| `EMAIL_FROM` | 仅用于 `--env r2andemail`：发件地址，属于你接入 Email Service 的域名 |

然后登录，打开 **Connectors（连接器）**，按照每个平台的指南（[也在这里](docs/connectors/README.md)）创建开发者应用并连接账号。

遇到问题，或者从 v2 升级？见[故障排查](docs/troubleshooting.md)（英文）。

## 功能

- 定时发布或立即发布，支持图片和视频，每个平台可以发到多个账号。
- Fanout 遵守每个平台的限制：宁可等待也不超限，并告诉你原因。
- 发布失败会重试三次，然后显示在管理后台；如果设置了邮件，也会发邮件通知。
- 只有你允许的邮箱才能通过 GitHub 或 Google 登录。
- Claude 等 AI 助手连接 `https://<你的-fanout>/mcp`，并在浏览器中请你批准。
- **活动**页面显示你以及你批准的 AI 助手在 Fanout 中做过的事，保留 90 天。
- Fanout 会检查自身配置，并准确指出哪项设置有误、如何修复。

| 帖子 | 账号 | 连接器 |
|---|---|---|
| ![帖子页面](docs/images/v2.0-posts.png) | ![账号页面](docs/images/v2.0-accounts.png) | ![连接器页面](docs/images/v2.0-providers.png) |

## 配置

所有设置都在 **Workers & Pages › fanout › Settings › Variables and Secrets** 下。Fanout 在每个请求时都会检查它们。导致无法登录的问题显示在设置页面；其他问题显示在管理后台的横幅中。[每项设置的详细说明](docs/configuration.md)（英文）。

| 名称 | 是否必需 | 说明 |
|---|---|---|
| `ALLOWED_EMAILS` | 是 | 允许登录的邮箱，用逗号分隔 |
| `ENCRYPTION_KEY` | 是 | 保护已保存的登录；至少 32 个随机字符 |
| `AUTH_GITHUB_ID`、`AUTH_GITHUB_SECRET` | GitHub 或 Google 二选一，需成对设置 | GitHub OAuth 应用 |
| `AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET` | GitHub 或 Google 二选一，需成对设置 | Google OAuth 客户端（Web 应用） |
| `EMAIL_FROM` | 用于邮件 | 发件地址，属于接入 Email Service 的域名 |
| `NOTIFY_EMAILS` | 否 | 谁接收通知邮件；不设置时发给 `ALLOWED_EMAILS` |
| `MEDIA_STORAGE_LIMIT_GB` | 否（默认 1） | Fanout 存储媒体的上限，单位 GB |

## 已测试的内容

"已测试"指从已部署的 Fanout 向真实账号发布过。其余部分都通过了自动化测试（共 497 个，针对每个平台的模拟实现），但还没有真实试用过。

- **已测试：** Facebook 主页、Facebook 商务主页、LinkedIn（个人）、LinkedIn 公司主页、Threads、Instagram (Facebook Business)、Bluesky、TikTok（私密账号，应用审核中）；部署按钮、Google 登录、媒体上传和清理、登录过期提醒、配合 Claude 使用的 MCP 服务器、通知邮件。
- **未测试：** X（连接已测试；因为每条帖子都收费，还没有试过发帖）、Instagram（Instagram 登录）。

## 开发

```sh
cp .dev.vars.example .dev.vars   # 然后填写
npm run dev                      # 在 http://localhost:8787 运行 Worker 和管理后台
npm run check                    # 类型检查、测试、构建和试运行部署，与 CI 相同
```

| 目录 | 内容 |
|---|---|
| `worker/` | Cloudflare Worker：API、调度器、连接器、MCP 服务器 |
| `web/` | 管理后台（React、Tailwind、Vite） |
| `shared/` | 两端共用的类型和常量 |
| `migrations/` | 数据库迁移，由 Worker 自己执行 |
| `docs/connectors/` | 连接器设置指南，由 `npm run docs` 生成 |

修改代码前请阅读 [CODING_STANDARDS.md](CODING_STANDARDS.md) 和 [GLOSSARY.md](GLOSSARY.md)。贡献按同样的 AGPL-3.0 许可证接受。发布：**Actions › Promote to release** 把 `release` 分支（本项目自己的部署从它构建）移到 `main` 或某个标签。

## 是怎么构建的

Fanout 由 Claude Code（Opus 5.5）构建。人负责提问、做决定，以及在各平台的开发者控制台里点击操作。需求、每一行代码、测试和文档都由 Claude 编写，每个拉取请求也由 Claude 合并。

| 版本 | 新增内容 | 实际耗时 | Claude 费用 |
|---|---|---|---|
| [v0.1.0](docs/how-v1.0-was-built.md) | 整个应用：8 个平台、管理后台、调度器、MCP 服务器 | 17.5 小时 | $91.03 |
| [v1.1](docs/how-v1.1-was-built.md) | 安全加固：活动日志、配置检查 | 1 小时 20 分钟 | $18.56 |
| [v2.0](docs/how-v2.0-was-built.md) | 首次真实部署、公司主页、媒体上限 | 约 7.5 小时 | 约 $15–18 |
| [v3.0](docs/how-v3.0-was-built.md) | Provider 改名为 Connector、移除 YouTube、部署按钮无需 R2 和邮件 | 3 小时 26 分钟 | $16.05 |
| **合计** | 9 个平台，419 个自动化测试，没有一行代码由人编写 | **约 29.5 小时** | **约 $141–144** |

## 许可证

Copyright (c) 2026 [MyNewWish LLC](https://mynewwish.com)。按 [GNU Affero General Public License v3.0 only](LICENSE) 许可。
