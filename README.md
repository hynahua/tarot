# 塔罗占卜

一个自己用的中文塔罗网页：写下问题、选主题和牌阵、洗牌抽牌、翻牌，然后由 Claude 根据问题和抽到的牌生成解读。

- **主题**：综合运势、感情、事业与学业、财运、人际关系、身心健康
- **牌阵**：每日一牌、过去·现在·未来、现状·阻碍·建议、凯尔特十字（10 张）
- **牌**：完整 78 张韦特塔罗，含正位/逆位

## 文件结构

| 路径 | 作用 |
|---|---|
| `public/` | 网页本身（`index.html`、`style.css`、`app.js`） |
| `public/data/cards.json` | 78 张牌的中文名、关键词和含义（由 `scripts/build-cards.py` 生成） |
| `public/cards/` | 牌面图片（1909 年韦特原版，公有领域） |
| `api/reading.js` | Vercel 后台函数：检查密码，调用 Claude，把解读一边生成一边传回网页 |
| `api/followup.js` | 追问：结合同一组牌（可加一张补充牌）继续回答 |
| `api/journal.js` | 塔罗日记的云端读写（需要先开通 Upstash Redis） |
| `lib/reading.js` | 解读和追问的提示词、主题和牌阵定义 |
| `lib/journal.js` | 通过 Upstash 的 REST 接口读写日记（每个账号一份） |
| `lib/auth.js` | 登录：配置了 Clerk 就用账号登录，否则用访问密码 |
| `lib/quota.js` | 每人每天的免费次数和全站每日上限 |
| `api/config.js` | 告诉网页该用哪种登录方式 |
| `public/ambience.js` | 小铺氛围：进门铃声、背景音乐、选牌和翻牌的音效、手机震动。所有声音都由代码用 Web Audio 实时合成，没有音频文件，也就没有第三方版权，随本仓库代码一起使用 |
| `public/vendor/clerk-zh-CN.js` | Clerk 登录界面的中文（来自 `@clerk/localizations`，MIT） |

## 发布到 Vercel

1. 在 [console.anthropic.com](https://console.anthropic.com) 注册并充值少量额度，创建一个 API 密钥。
2. 用 GitHub 账号登录 [vercel.com](https://vercel.com)，选择 **Add New → Project**，导入 `tarot` 仓库。
3. 在 **Environment Variables** 里添加两项：
   - `ANTHROPIC_API_KEY`：第 1 步的密钥
   - `APP_PASSWORD`：你自己设的访问密码
4. 点击 **Deploy**。完成后打开 Vercel 给的网址，第一次解读时输入访问密码，浏览器会记住它。

没有设置 `APP_PASSWORD` 时，线上的解读接口会拒绝所有请求，避免别人用掉你的额度。

### 开通塔罗日记的云端同步（可选）

不开通时，日记只保存在当前浏览器里；开通后，手机和电脑看到的是同一份日记，浏览器里原有的记录会在第一次打开网站时自动上传。

1. 在 Vercel 打开 `tarot` 项目，进入 **Storage** 标签页，点 **Create Database**。
2. 选择 **Upstash for Redis**（在 Marketplace 里），选免费方案，地区选离你近的（例如 Sydney）。
3. 创建后把它 **Connect** 到 `tarot` 项目，勾选所有环境。Vercel 会自动加上 `KV_REST_API_URL` 和 `KV_REST_API_TOKEN` 这两个环境变量。
4. 回到 **Deployments**，对最新的部署点 **Redeploy**，让新变量生效。
5. 打开网站右上角的「塔罗日记」，看到“已同步到云端”就说明成功了。

日记接口和解读一样需要登录（或访问密码）。

### 开通账号登录（Clerk，可选）

开通后，任何人都可以用邮箱或 Google 注册登录，每个账号有自己的日记。没开通时，网站继续用访问密码。

1. 在 [clerk.com](https://clerk.com) 注册，创建一个应用（Application），登录方式勾选 **Email** 和 **Google**。
2. 在 Clerk 后台的 **API keys** 页面复制 **Publishable key**（`pk_` 开头）和 **Secret key**（`sk_` 开头）。
3. 在 Vercel 的 tarot 项目 → **Settings → Environment Variables** 里添加：
   - `CLERK_PUBLISHABLE_KEY`（写成 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` 也可以）：Publishable key
   - `CLERK_SECRET_KEY`：Secret key
   - `OWNER_EMAIL`：站长的邮箱（用它注册的账号没有次数限制，并会接收开通账号前的旧日记）
4. 重新部署。

陌生人的用量限制（都可以用环境变量调整，按墨尔本时间每天零点重置）：

| 变量 | 默认值 | 含义 |
|---|---|---|
| `DAILY_READINGS` | 3 | 每个账号每天可以占卜几次 |
| `DAILY_FOLLOWUPS` | 1 | 每个账号每天可以追问几次 |
| `DAILY_TIDY` | 20 | 每个账号每天整理问题的次数 |
| `DAILY_TRANSLATE` | 30 | 每个账号每天切换语言时翻译解读的次数（游客是 `DAILY_GUEST_TRANSLATE`，默认 3） |
| `GLOBAL_DAILY_AI` | 100 | 全站（站长除外）每天占卜加追问的总次数上限 |
| `DAILY_GUEST_READINGS` | 1 | 每个游客（按网络地址算）每天可以占卜几次 |
| `GLOBAL_DAILY_GUEST` | 30 | 所有游客加起来每天最多占卜几次 |

开通账号登录后，打开网站会先看到入口页，可以登录 / 注册，也可以「游客进入」。游客能占卜，但不保存记录、不能追问。

次数统计存在 Upstash 里，所以开放注册前需要先开通 Upstash；没开通时只有站长能用。开通 Clerk 后，`APP_PASSWORD` 就不再起作用，可以删掉。

## 本地预览

```bash
npm install
ANTHROPIC_API_KEY=你的密钥 npm run dev
# 打开 http://localhost:3000
```

## 自动质检和自动上线

1. 每次 push 或开 PR，GitHub Actions 会运行 `npm run check`（配置在 `.github/workflows/check.yml`）：检查代码语法、78 张牌和图片是否齐全、有没有误把密钥提交进来、线上密码保护是否正常、网站能否启动。PR 页面上绿勾表示通过，红叉点进去能看到哪里出了问题。
2. PR 合并进 `main` 后，Vercel 会自动部署，大约一分钟后线上网址就是最新版本。每个 PR 也会有一个 Vercel 预览链接，合并前可以先看效果。

本地也可以跑同样的检查：`npm run check`。
