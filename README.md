# Shopify 管理端 SPA

Vite、React 19 和 Ant Design 提供管理页面。随附的 Node 服务负责 Shopify 鉴权、读取店铺名称和分发前端文件。需要 Node.js 24 或更高版本。

## 本地启动

```sh
npm ci
npm run dev
```

默认开发配置使用本地示例数据。首页显示当前环境、接入方式和读取结果。

| 命令 | Vite 模式 | 默认接入方式 |
| --- | --- | --- |
| `npm run dev`、`npm run build:dev` | dev | demo |
| `npm run build:beta` | beta | standalone |
| `npm run build:prod` 或 `npm run build` | production | standalone |

## 接入 Shopify

在 Dev Dashboard 的应用版本里设置 HTTPS App URL。内嵌模式勾选 **Embed app in Shopify admin**。外跳模式关闭内嵌，并把同源的 `/auth/callback` 完整 URL 加入允许列表。应用版本与 Web 服务分别发布。

内嵌联调在本机 `.env.beta.local` 中填写以下公开配置，将示例值替换为 App 的 Client ID。外跳联调将模式改为 `standalone`。

```dotenv
VITE_APP_MODE=embedded
VITE_SHOPIFY_API_KEY=YOUR_PUBLIC_CLIENT_ID
VITE_BASE_URL=/api
```

为 Node 进程设置 `SHOPIFY_APP_URL`（公网 HTTPS 源）和 `SHOPIFY_API_SECRET`。外跳模式还需 `SHOPIFY_API_KEY`。如业务需要额外权限，将 `SHOPIFY_SCOPES` 与 App 版本所需范围同步。可以用受版本控制忽略的 `.env.server.local` 为 `npm start` 提供服务器变量。

```sh
npm run build:beta
npm start
```

默认端口为 3000，可用 `PORT` 修改。运行 `ngrok http http://127.0.0.1:3000 --inspect=false`，将分配的 HTTPS 源同步到 App URL 和 `SHOPIFY_APP_URL`。隧道地址变更时需要重新生效对应的配置。在 Shopify 的应用菜单打开内嵌页面。

| 入口 | 用途 |
| --- | --- |
| `/healthz` | 返回进程状态与当前接入方式 |
| `/api/status.json` | demo 模式的公开示例 |
| `/api/status` | 内嵌模式校验 ID token，外跳模式校验签名会话，然后读取店铺名称 |
| `/auth/login`、`/auth/callback`、`/auth/logout` | 外跳模式的登录、授权回调和同源 POST 退出 |

外跳示例的 online session 保存在单个 Node 进程内，进程重启后需重新登录。多实例部署应接入共享的服务端会话存储。内嵌请求按当前员工交换 online access token。静态文件或 `/healthz` 可访问时，仍需从后台看到店铺名称才能确认鉴权完成。

## 构建与交付

`npm run lint` 检查代码。Dockerfile 将编译和运行分成两阶段，构建参数为 `BUILD_MODE`、`VITE_APP_MODE` 和公开的 `VITE_SHOPIFY_API_KEY`。服务端密钥只在容器运行时注入。公网入口通过 HTTPS 反向代理到 Node，以保留各页面的 CSP 与 API 状态码。

GitHub Actions 在 push 和 pull request 运行代码检查与构建。手动运行 Shopify SPA 工作流可选择 beta 或 production 和接入方式。内嵌构建从同名 GitHub Environment 的 `SHOPIFY_CLIENT_ID` 变量取公开 ID。下载的 `spa.tgz` 包含 `dist`、`server` 和 npm 清单，可在 Node 24 环境内安装运行依赖后启动。
