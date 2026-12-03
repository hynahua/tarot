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
| `lib/reading.js` | 解读的提示词、主题和牌阵定义 |

## 发布到 Vercel

1. 在 [console.anthropic.com](https://console.anthropic.com) 注册并充值少量额度，创建一个 API 密钥。
2. 用 GitHub 账号登录 [vercel.com](https://vercel.com)，选择 **Add New → Project**，导入 `tarot` 仓库。
3. 在 **Environment Variables** 里添加两项：
   - `ANTHROPIC_API_KEY`：第 1 步的密钥
   - `APP_PASSWORD`：你自己设的访问密码
4. 点击 **Deploy**。完成后打开 Vercel 给的网址，第一次解读时输入访问密码，浏览器会记住它。

没有设置 `APP_PASSWORD` 时，线上的解读接口会拒绝所有请求，避免别人用掉你的额度。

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
