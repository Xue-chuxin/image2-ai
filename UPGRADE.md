# 升级指南

这份文档面向已经自行部署 Image2 AI 生图系统的用户。升级前请先备份数据库、`.env.production` / `.env.local` 和图片存储目录或 Docker volume。

## 升级到 v0.2.0（UI 重构与控制台）注意事项

v0.2.0 是一次大版本界面重构，升级前请完整阅读本节：

- **前台模板下线**：旧版 `glass_app` / `tdesign_workspace` 双模板已移除，前台固定为新版浅色侧边栏布局；后台「前台模板」配置不再生效，无需处理。
- **管理后台迁移**：`/admin` 及全部子页面迁移到控制台 `/console`（旧地址自动跳转）；管理员改为在控制台登录页使用邮箱 + 密码登录，账号数据不变。
- **用户中心迁移**：`/account` 迁移到控制台 `/console#/account/overview`（旧地址自动跳转），充值、订单、流水功能不变。
- **源码部署新增构建步骤**：构建前台后需要额外执行 `npm run build:console` 生成控制台静态产物（首次会自动通过 npx 使用 pnpm 安装 `console/` 依赖，需 Node >= 22 构建控制台；仅运行 Next.js 服务仍兼容 Node 20）。`scripts/update.sh source` 已包含该步骤。
- **Docker 部署无需额外操作**：`docker compose up -d --build` 会在镜像内自动构建控制台。
- 数据库无新迁移，环境变量无新增必填项。

## 升级前检查

- 确认当前项目目录是通过 Git 克隆的仓库。
- 确认本地没有未提交的二开改动：`git status --short`。
- 备份 PostgreSQL 数据库。
- 备份本地图片目录，默认是 `public/storage`；Docker 部署默认持久化 `/app/public/storage/generated`、`/app/public/storage/uploads` 和 `/app/storage/private`（私有文件）三个 Compose volume。
- 若部署在 Nginx / Caddy / Cloudflare 等可信反向代理之后，升级后请在 `.env.production` 增加 `TRUST_PROXY="true"`，否则限流会把所有请求视为同一来源（更保守，但共用同一额度）。直接暴露端口的部署保持为空。
- 生产环境会话 Cookie 现在默认带 `Secure`；如果你确实通过纯 HTTP 访问（例如内网），需设置 `AUTH_COOKIE_SECURE="false"`，否则登录后 Cookie 不会被浏览器保存。
- 第三方登录（GitHub / Google）在生产环境请确保 `NEXT_PUBLIC_SITE_URL` 已配置为公网地址，不再从 `X-Forwarded-Host` 推断。
- 查看 `CHANGELOG.md`，确认是否有新的环境变量、数据库迁移或破坏性变更。

## 源码部署升级

适合使用 Node.js、PM2、systemd 或面板直接运行项目的部署方式。

```bash
git pull --ff-only
npm ci
npm run prisma:generate
npm run db:migrate
npm run build
```

然后按自己的进程管理方式重启服务，例如：

```bash
pm2 restart image2-ai
```

如果你的生产环境变量文件不是当前 shell 已加载的环境变量，可以使用升级脚本：

```bash
IMAGE2_ENV_FILE=.env.production bash scripts/update.sh source
```

脚本会加载指定 env 文件，但不会打印任何密钥内容。

## Docker Compose 升级

### 使用项目自带 PostgreSQL

```bash
git pull --ff-only
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production logs -f web
```

Web 容器启动时会执行 `prisma migrate deploy`。如果迁移失败，先不要反复重启容器，应该查看日志并恢复数据库备份或修复配置。

也可以使用脚本：

```bash
bash scripts/update.sh docker
```

升级脚本会在重建前检查旧 Web 容器。如果检测到旧版 Compose 仍把图片 volume 挂载在 `/app/public/generated` 或 `/app/public/uploads`，脚本会先备份旧容器内真实写入目录 `/app/public/storage`，重建后回填到新的 `/app/public/storage/generated` 和 `/app/public/storage/uploads` volume。默认备份目录是 `.image2-storage-backups/`，也可以手动指定：

```bash
IMAGE2_STORAGE_BACKUP_DIR=/data/image2-backups bash scripts/update.sh docker
```

### 使用已有 PostgreSQL，仅启动 Web

```bash
git pull --ff-only
docker compose --env-file .env.production -f docker-compose.web.yml up -d --build
docker compose --env-file .env.production -f docker-compose.web.yml logs -f web
```

也可以使用脚本：

```bash
bash scripts/update.sh docker-web
```

仅 Web 模式同样会执行旧版图片目录备份和回填。如需自定义备份根目录：

```bash
IMAGE2_STORAGE_BACKUP_DIR=/data/image2-backups bash scripts/update.sh docker-web
```

如果你在后台或环境变量里改过 `STORAGE_LOCAL_BASE_DIR`、`STORAGE_GENERATED_PREFIX` 或 `STORAGE_UPLOADS_PREFIX`，请同步检查自己的 Compose volume 目标路径是否仍与实际存储路径一致。

## 环境变量变更

每次升级后建议对比 `.env.example` 和自己的 `.env.production` / `.env.local`：

```bash
diff -u .env.example .env.production
```

不要直接覆盖自己的生产环境变量文件。新增变量应手动复制并填写，API Key、数据库密码、Cookie、Token 等敏感信息不要提交到仓库。

## 有本地二开时如何升级

如果你修改过代码，推荐把自己的项目作为 fork 维护，然后把官方仓库作为 `upstream`：

```bash
git remote add upstream git@github.com:Xue-chuxin/image2-ai.git
git fetch upstream
git merge upstream/main
```

出现冲突时，优先保留自己的部署配置和密钥，按业务代码差异逐个解决。不要使用 `git reset --hard` 直接覆盖本地二开。

## 回滚建议

回滚前先确认是否已经执行过新的数据库迁移。代码可以切回旧版本，但数据库结构不一定能自动回退。

源码部署可以切换到旧 tag 后重新安装和构建：

```bash
git checkout v0.1.0
npm ci
npm run prisma:generate
npm run build
```

Docker 部署可以切换到旧 tag 后重新构建：

```bash
git checkout v0.1.0
docker compose --env-file .env.production up -d --build
```

如果数据库迁移已经造成不兼容，请优先从升级前的数据库备份恢复。
