# Fanout

[English](README.md) | 简体中文

轻量版的 [Postiz](https://postiz.com) 和 [TryPost](https://trypost.it)，没有复杂的部署：不用服务器，不用 Docker，也不用自己运维数据库。一键部署到你自己的 Cloudflare 账号。

一个自托管的社交媒体定时发布工具，运行在你自己的 Cloudflare 账号上，免费套餐即可。一篇帖子写一次，就能发到 Bluesky、X、LinkedIn（个人主页和公司主页）、Threads、Instagram、Facebook 主页、Facebook 商务主页和 TikTok 上的多个账号。可以在管理后台操作，也可以让 AI 助手通过 MCP 操作。

- 定时发布或立即发布，支持图片和视频，每个平台可以发到多个账号。
- Fanout 遵守每个平台的频率限制：宁可等待也不超限，并告诉你原因。
- 发布失败会自动重试三次，之后显示在管理后台（如果配置了，也会发邮件）。点**重试**可以再试一次。
- 只有你允许的邮箱才能登录，用 GitHub 或 Google 账号登录。
- Claude 等 AI 助手连接 `https://<你的-fanout>/mcp`，并在浏览器里请求你批准。
- **活动**页面记录你和你批准的 AI 助手在 Fanout 里做过的事：登录和每一次修改，保留 90 天。
- Fanout 会自己检查配置，并准确指出哪个变量错了、怎么改（见[配置](#配置)）。

> **状态：v3.0。** Provider 改名为 **Connector（连接器）**，移除了 YouTube，部署按钮在任何账号上都能用（上传和邮件通过 `--env` 添加，见[部署](#部署)）。v3.0 需要全新部署：它无法升级 v2 的数据库。v2.0 曾通过部署按钮部署，并向真实的个人和公司账号发布了文字、图片和视频（见[已测试的内容](#已测试的内容)）。其他平台通过了自动化测试（共 419 个，针对每个平台的模拟实现），但还没有向真实账号发布过。
>
> Fanout 几乎完全由 Claude Code 编写需求、设计和实现，人只负责做决定和在各平台的开发者控制台里点击操作：[v0.1.0 是怎么构建的](docs/how-v1.0-was-built.md)（一天完成），[v1.1 是怎么构建的](docs/how-v1.1-was-built.md)（安全加固版本，约一个半小时），[v2.0 是怎么构建的](docs/how-v2.0-was-built.md)（首次真实部署和公司主页），以及 [v3.0 是怎么构建的](docs/how-v3.0-was-built.md)（连接器，以及在任何账号上都能用的部署）。

| 帖子 | 账号 | 平台 |
|---|---|---|
| ![帖子页面：五篇已发布到 LinkedIn、Facebook 主页、Facebook 商务主页和 YouTube 的帖子](docs/images/v2.0-posts.png) | ![账号页面：已连接的 LinkedIn、Facebook 主页、Facebook 商务主页和两个 YouTube 频道](docs/images/v2.0-accounts.png) | ![平台页面：十个平台及各自开发者应用的状态](docs/images/v2.0-providers.png) |

## 已测试的内容

"已测试"指从已部署的 Fanout 向真实账号发布过；其余部分只有自动化测试覆盖。

| 平台 | 真实环境状态 | 测试内容 |
|---|---|---|
| Facebook 主页 | 已测试 | 向自己拥有的主页发布文字帖和带图片的帖子 |
| Facebook 商务主页 | 已测试 | 向商务资产组合（Business portfolio）拥有的主页发布文字帖 |
| LinkedIn（个人） | 已测试 | 向个人主页发布文字帖和带图片的帖子 |
| LinkedIn 公司主页 | 已测试 | 以公司主页身份发布 |
| X | 未测试 | 开发者应用已配置，但 X 每发一条帖子都从预付额度中扣费，所以没有发布真实帖子 |
| Bluesky | 未测试 | |
| Threads | 未测试 | |
| Instagram | 未测试 | |
| TikTok | 未测试 | |

| 功能 | 真实环境状态 |
|---|---|
| 部署按钮，部署后再设置密钥 | 已测试 |
| 用 Google 登录 | 已测试 |
| 上传媒体，发布后删除媒体 | 已测试 |
| 令牌过期提醒 | 已测试 |
| MCP 服务器，用 Claude 作为 AI 助手 | 已测试 |
| 通知邮件（用 `--env r2andemail` 部署） | 已测试 |

## 部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/fanout)

这个按钮会把本仓库 fork 到你的 GitHub 账号，并部署到你 Cloudflare 账号的 Workers 免费套餐上。它会自动创建 D1 数据库和 KV 命名空间，不需要填写任何内容：所有密钥都在部署之后添加（见[部署之后](#部署之后)）。

**这个按钮部署的版本不含上传和邮件**，因此任何账号都能部署成功。Fanout 可以发布文字帖子；管理后台会提示上传已关闭。

**想要上传，或上传加邮件**，先完成下表中的前置步骤，再从 GitHub 导入本仓库（**Workers & Pages › Create › Import a repository**），并填写表中的部署命令。如果已经用按钮部署过，就在 **Workers & Pages › fanout › Settings › Builds** 中修改部署命令。两种方式都不需要改代码。

| 你想要 | 前置步骤 | 部署命令 |
|---|---|---|
| 上传（图片和视频） | 启用 **R2 Object Storage**（10 GB 以内免费，但 Cloudflare 要求绑定付款方式） | `npx wrangler deploy --env r2` |
| 上传和通知邮件 | 再把一个域名接入 **Email Service**，然后设置 `EMAIL_FROM` | `npx wrangler deploy --env r2andemail` |

修改部署命令后，重新构建（推送一个提交，或点 **Retry build**）。Instagram 和 TikTok 每篇帖子都需要文件，所以需要 R2。R2 超出免费额度后不会停止服务，而是对超出部分收费，所以 Fanout 默认在已存储的媒体达到 **1 GB** 时拒绝上传；需要更多时用 `MEDIA_STORAGE_LIMIT_GB` 调高。媒体发布后，Fanout 也会将其删除。

### 或者用终端

需要 Node 22.22 或更高版本，以及一个免费的 Cloudflare 账号。

```sh
git clone https://github.com/MyNewWish/fanout.git
cd fanout
npm install
npm run setup
```

`npm run setup` 会登录 Cloudflare，询问哪些邮箱可以登录，然后部署并保存密钥。它会在你的账号上创建一个 D1 数据库、一个 R2 存储桶和一个 KV 命名空间。随时可以再次运行；它不会替换你的加密密钥。

### 部署之后

1. **密钥。** 打开你的 Fanout 网址。配置完成之前，它会显示一个设置页面，列出缺少的内容。在 Cloudflare 控制台的 **Workers & Pages › fanout › Settings › Variables and Secrets** 下添加以下变量。`ENCRYPTION_KEY` 和登录应用的密钥（`AUTH_GITHUB_SECRET` 或 `AUTH_GOOGLE_SECRET`）选择 **Type: Secret**，让它们保持隐藏；其他的可以选 **Text**。重新部署时两种都会保留：
   - **`ALLOWED_EMAILS`**：允许登录的邮箱，用英文逗号分隔（不要用分号或换行）。
   - **`ENCRYPTION_KEY`**：至少 32 个字符的随机密钥。它保护所有已保存的登录和平台应用（Connector App）密钥，并为媒体链接签名。设置页面会在浏览器里生成一个，并提供**复制**按钮。克隆仓库后，`npm run generate-key` 也能生成（任何操作系统），或者用 `openssl rand -base64 32`。请妥善保管：以后更换它，意味着要重新连接每个账号、重新保存每个平台应用。如果误改了，把旧密钥放回去就能恢复一切。
   - **登录应用**：设置页面会显示准确的回调地址，以及创建 GitHub 或 Google 登录应用的步骤。把它的 ID 和密钥保存为 `AUTH_GITHUB_ID` 和 `AUTH_GITHUB_SECRET`（或 `AUTH_GOOGLE_ID` 和 `AUTH_GOOGLE_SECRET`）。

   在 `ALLOWED_EMAILS`、`ENCRYPTION_KEY` 和登录应用都设置好之前，任何人都无法登录：新实例默认是锁定的，而不是开放的。
2. **平台。** 登录后打开**平台**页面。每个平台都有创建开发者应用的分步指南，并已填好你的网址。然后连接你的账号。
3. **通知邮件（可选）。** 如果你在 Cloudflare 上有域名，见**设置 › 通知邮件**和[配置](#配置)。
4. **检查。** `npm run smoke -- https://<你的-fanout>` 会检查管理后台、登录拦截和 MCP 服务器。设置 `FANOUT_SESSION`（你的会话 cookie，格式 `name=value`）后，它还会授权一个 MCP 客户端再撤销。设置测试账号的 `BLUESKY_HANDLE` 和 `BLUESKY_APP_PASSWORD` 后，它还会发布一条帖子。

### 再次部署

想部署多少次都可以。之后的部署会复用 D1 数据库、R2 存储桶、KV 命名空间和 Durable Objects 及其数据，并保留你的密钥。部署后的第一个请求（以及每次定时任务运行时），Worker 会自己升级数据库：只执行数据库 `d1_migrations` 表中尚未记录的迁移，每个只执行一次。

### 部署失败时

- **已启用 R2 但上传仍是关闭的**：部署命令里没有 `--env r2`。按上表设置，然后重新构建。
- **`The KV Namespace "fanout-oauth-kv" already exists`**：首次部署在创建命名空间之后、上传 Worker 之前失败了，所以重试时无法判断这个命名空间是自己的。在 **Storage & Databases › KV** 下删除 `fanout-oauth-kv`（它是空的，因为 Worker 从未运行过），或者运行 `npx wrangler kv namespace delete --namespace-id <它的 id>`，然后重试。不要把它的 ID 写进 `wrangler.jsonc`。成功部署一次之后，就不会再出现这个问题。

更新：拉取最新代码后重新部署即可。数据库会在第一个请求时自己升级。

**从 v2.x 升级：** 这个版本把 Provider 改名为 Connector（连接器），并移除了 YouTube。它无法升级 v2 的数据库。请在 Cloudflare 中删除 D1 数据库 `fanout`，再移除 Worker 的 `DB` 绑定（**Workers & Pages › fanout › Settings › Bindings**）：否则 wrangler 会去查找已删除的数据库，并报错 "could not be found [code: 7404]"。然后重新构建：推送一个提交，或在 Worker 的 Builds 标签页点 **Retry build**（或在本地运行 `npm run deploy`）。只有构建会运行 `wrangler deploy` 并创建新数据库；在 Deployments 标签页重新部署旧版本会保留它原来的绑定。最后重新连接你的账号（见[这项决定](docs/adr/0001-connector-name-and-fresh-deployment.md)）。

## 配置

Fanout 通过 Worker 变量和密钥（都在首次部署后，于 Cloudflare 控制台的 **Workers & Pages › fanout › Settings › Variables and Secrets** 下设置）以及 `wrangler.jsonc` 中的绑定来配置。每个请求和每次定时任务运行时，它都会检查全部配置。每个**配置问题**都会指出变量名、错在哪里以及如何修复，分为两类：

- **阻断性问题**：显示在公开的设置页面上；修复之前 Fanout 只显示这个页面，任何人都无法登录；
- **警告**：以横幅形式显示在管理后台，只有已登录用户能看到，Fanout 照常运行。

每个问题也会记录在 Workers Logs 中，前缀为 `fanout config:`，每个 Worker 实例记录一次，每次定时任务运行时也会记录。消息和日志只写变量名，从不写变量值。

| 名称 | 是否必需 | 格式 | 出错时 | Fanout 在哪里报告 |
|---|---|---|---|---|
| `ALLOWED_EMAILS` | 是，首次部署后设置 | 用英文逗号分隔的邮箱 | 为空、用 `;` 或换行分隔、或某项不是邮箱：阻断，因为没人能登录 | 设置页面，日志 |
| `ENCRYPTION_KEY` | 是，首次部署后设置 | 至少 32 个随机字符，来自设置页面、`npm run generate-key` 或 `openssl rand -base64 32` | 缺失：阻断。太短：新实例上阻断；已保存账号或平台应用后为警告（更换意味着要重新连接） | 设置页面或横幅，日志 |
| `ENCRYPTION_KEY`（被更换） | | 加密已保存数据时用的密钥 | 已保存的登录和平台应用密钥无法读取：阻断。发布任务（Delivery）会以此原因失败，并产生一条通知。放回之前的密钥即可修复，或按消息说明从头开始 | 设置页面，通知，帖子详情，日志 |
| `AUTH_GITHUB_ID`、`AUTH_GITHUB_SECRET` | GitHub 或 Google 至少一组完整配置 | GitHub OAuth App 的 Client ID 和一个 client secret | 没有完整的一组：阻断。只设置了一半：如果没配 Google 则阻断，否则为警告（隐藏 GitHub 按钮）。被 GitHub 拒绝（密钥或回调地址错误）：登录页面会说明并指出这两个变量 | 设置页面或横幅，登录页面，日志 |
| `AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET` | GitHub 或 Google 至少一组完整配置 | 类型为 Web application 的 Google OAuth 客户端的 client ID 和 secret | 同 GitHub | 设置页面或横幅，登录页面，日志 |
| `EMAIL` 绑定 | 否，用于通知邮件 | 用 `--env r2andemail` 部署时添加 | 设置了它却没设置 `EMAIL_FROM`，或反过来：警告，且通知邮件关闭 | 横幅，日志 |
| `EMAIL_FROM` | 否，用于通知邮件 | 已接入 Cloudflare Email Service 的域名上的发件地址 | 不是邮箱地址，或没有 `EMAIL` 绑定：警告 | 横幅，日志 |
| `NOTIFY_EMAILS` | 否 | 用英文逗号分隔的邮箱；不设置时，通知邮件发给 `ALLOWED_EMAILS` | 用 `;` 或换行分隔，或某项不是邮箱：警告 | 横幅，日志 |
| `MEDIA_STORAGE_LIMIT_GB` | 否（默认 1） | Fanout 接受的媒体存储总量，单位 GB，例如 `5`。会超出的上传在存储任何内容之前就被拒绝；**设置 › 媒体存储**显示用量。试用过 Fanout 之后再调高 | 不是正数：警告，并使用默认值。超过 R2 免费的 10 GB：警告，因为 R2 对超出免费额度的存储收费 | 横幅，日志 |
| `MEDIA` 绑定 | 否，用于上传 | 用 `--env r2` 或 `--env r2andemail` 部署时添加 | 缺失：警告，且上传关闭 | 横幅，设置页面，日志 |
| `DB`、`OAUTH_KV`、`DELIVERY`、`ACCOUNT`、`ASSETS` 绑定 | 是 | 与仓库中的 `wrangler.jsonc` 一致 | 缺失：阻断 | 设置页面，日志 |

登录应用被拒绝时，日志中还会有 GitHub 或 Google 自己的错误码，例如 `incorrect_client_credentials` 或 `redirect_uri_mismatch`。

## 平台

每个平台都需要你自己的开发者应用，只需创建一次。管理后台的**平台**页面会一步步引导你，并已填好你的网址。同样的步骤也在 [docs/connectors](docs/connectors/README.md) 中（英文）。

## 开发

```sh
cp .dev.vars.example .dev.vars   # 然后填写
npm run dev                      # 构建管理后台，并在 http://localhost:8787 运行 Worker
npm run check                    # 类型检查、测试、构建和试运行打包，与 CI 相同
```

本地运行时，D1、R2、KV 和 Durable Objects 都由 wrangler 模拟，数据保存在 `.wrangler/state/` 下的 SQLite 文件中；删除该目录即可从头开始。

| 目录 | 内容 |
|---|---|
| `worker/` | Cloudflare Worker：API、调度器、各平台实现（Connector）、MCP 服务器 |
| `web/` | 管理后台（React、Tailwind、Vite） |
| `shared/` | 前后端共用的类型和常量 |
| `migrations/` | 数据库迁移，部署后的第一个请求时由 Worker 执行 |
| `scripts/` | 引导式部署和 `npm run generate-key` |
| `docs/connectors/` | 平台配置指南，由 `npm run docs` 根据各平台的指南数据生成 |

修改代码前请阅读 [CODING_STANDARDS.md](CODING_STANDARDS.md) 和 [GLOSSARY.md](GLOSSARY.md)（英文）。每个源文件都以规范第 8 节中的许可证头开头。

## 贡献

每个源文件都以 [CODING_STANDARDS.md](CODING_STANDARDS.md) 第 8 节中的许可证头开头；缺少时 `npm run lint`（`npm run check` 和 CI 的一部分）会失败。平台文档是生成的：修改平台指南后运行 `npm run docs`，否则测试会失败。贡献以同样的 AGPL-3.0 许可证接受。

发布：**Actions › Promote to release › Run workflow** 会把 `release` 分支快进到 `main`（或 `v2.0` 这样的标签）。本项目自己的 Cloudflare 部署从 `release` 分支构建，所以合并到 `main` 不会再触发部署。通过部署按钮 fork 的仓库仍然从 `main` 构建。

## 构建过程

Fanout 由 Claude Code（Opus 5.5）构建。人负责提问、做决定，以及在各平台的开发者控制台里点击操作；需求、任务单、每一行代码、测试和文档都由 Claude 编写，每个拉取请求也由 Claude 创建和合并。

| 版本 | 新增内容 | 自动化程度 | Claude 活跃时间 | 总耗时 | 人发送的消息 | Claude token（输出 / 缓存读取） | Claude 费用 |
|---|---|---|---|---|---|---|---|
| [v0.1.0](docs/how-v1.0-was-built.md) | 整个应用：8 个平台、管理后台、调度器、MCP 服务器 | 需求、25 个任务单、代码和评审全部由 Claude 完成；连续 14 个任务单期间人没有发送任何消息 | 约 6 小时 | 17.5 小时 | 约 10 条做决定的消息 | 1.2 M / 200.4 M | $91.03 |
| [v1.1](docs/how-v1.1-was-built.md) | 安全加固：活动日志、配置检查 | 安全扫描、2 份需求、7 个任务单由最多 3 个并行智能体完成，双维度评审 | 41 分钟（另有 69 分钟的子智能体并行运行） | 1 小时 20 分钟 | 15 | 311 k / 43.9 M | $18.56 |
| [v2.0](docs/how-v2.0-was-built.md) | 首次真实部署、公司主页、1 GB 媒体上限 | 真实使用中发现的每个问题都由 Claude 诊断、修复、测试并合并；人负责控制台操作 | 约 2 小时 40 分钟（另有 18 分钟子智能体） | 约 7.5 小时 | 52，大多是提问和粘贴的报错 | 195 k / 40 M | 约 $15–18（根据 token 估算） |
| [v3.0](docs/how-v3.0-was-built.md) | Provider 改名为 Connector、移除 YouTube、部署按钮无需 R2 和邮件 | 改名、移除、部署修复和文档由 Claude 完成；人选定命名和部署方案，并执行真实部署 | 25 分钟（API 时间） | 3 小时 26 分钟 | 约 40 | 161 k / 48.8 M | $16.05 |
| **合计** | 9 个平台，419 个自动化测试 | 没有一行代码由人编写 | **约 10 小时** | **约 29.5 小时** | **约 117** | **约 1.9 M / 333 M** | **约 $141–144** |

## 许可证

Copyright (c) 2026 [MyNewWish LLC](https://mynewwish.com)。采用 [GNU Affero General Public License v3.0 only](LICENSE) 许可证。
