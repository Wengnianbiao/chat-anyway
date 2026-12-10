# 同频 · AI 群聊

同频是一个纯前端多角色聊天室。群聊、角色提示词和聊天记录保存在当前浏览器。

## 启动

需要 Node.js 20.19+ 或 22.12+，以及 pnpm。

```sh
pnpm install
pnpm dev
```

访问 [http://127.0.0.1:4173](http://127.0.0.1:4173)。本机开发预览读取 `~/Documents/myproject/iflow-agent/.env` 中的 DeepSeek 配置。配置文件在别处时，可以设置 `IFLOW_AGENT_ENV` 指向对应文件。页面在浏览器里直接请求 DeepSeek。

## 聊天

- 创建或进入一个群聊，在成员面板添加 AI 角色，填写角色名称和提示词。点击成员可以编辑或移出。
- 发送消息后，角色会根据聊天内容决定谁来接话。使用「提及角色」或输入 `@角色名`，可以只让指定 AI 回复。
- 点击「开始自由讨论」可以让 AI 自己聊。发言上限允许提前停下来，话题聊完就等你继续。可以点击「停止回复」，也可以直接发消息插话。
- 角色会记住你明确说过的偏好和称呼。在「我的偏好」可以查看、编辑或删除这些记录。

## 保存与备份

群聊、角色提示词和聊天记录保存在当前浏览器。同一浏览器再次打开同一个站点时可以继续使用。角色编辑和聊天输入会自动保存草稿，点击「保存角色」后，新提示词才会生效。

换浏览器或设备前，可以从左下角「本地数据」导出 JSON 备份，再在新环境导入。导入会保留已有群聊。备份包含群聊、聊天记录、角色、草稿和偏好，API Key 仍由「模型连接」单独管理。

## 静态构建

```sh
pnpm build
pnpm preview
```

`dist/` 可以放在静态站点上。构建产物不包含本机密钥。打开静态版后，通过「模型连接」手动输入 DeepSeek API Key，保存后刷新当前标签页仍可使用。勾选「记住此浏览器」可在关闭标签页后保留配置。Key 可在「模型连接」清除，不会随数据备份导出。纯前端调用时，浏览器的开发者工具可查看出站请求所用的密钥。

## GitHub Pages

将项目推到 GitHub 仓库的 `main` 分支。在仓库的 **Settings → Pages** 中，将 **Source** 设为 **GitHub Actions**。第一次启用后，可以在 **Actions → Deploy to GitHub Pages** 中点击 **Run workflow**。之后每次推送到 `main`，工作流都会构建并发布 `dist/`。

部署成功后，工作流会显示站点地址。打开站点后，在「模型连接」中输入自己的 DeepSeek API Key。工作流只需要仓库自动提供的 GitHub 权限，不需要额外设置 DeepSeek Secrets。

## 欢迎插图

使用内置 ImageGen 生成，缩放后保存为 [`public/chat-bubbles.png`](public/chat-bubbles.png)。生成提示词如下。

> Use case: stylized-concept. Asset type: transparent desktop app welcome banner illustration, displayed at 290 by 230 px. Create an original friendly 3D clay render for a modern Chinese AI group chat app, simple three expressive soft puffy chat bubble characters clustered slightly to the right with airy floating composition. Large upright periwinkle/lilac bubble in the center-left with two small glossy dark indigo eyes and tiny smile, smaller buttery pale lemon chat bubble overlapping its bottom right with a face, a tiny rounded desaturated sky-blue bubble above right with its own eyes. Put one two-tone lilac four-point highlight and one tiny muted-blue floating dot around them, no more details. The round bubbles have recognizable small speech tails. Elevated soft clay texture with gently frosted surface, studio highlights, smooth ambient contact shadows, clear rounded silhouettes, slightly angled toy-like forms. Palette periwinkle #9e95ff, lilac #c6baff, pale cream #ffe9a3 and pale azure #a5c6ff. No flat background, no floor or display platform, no border, no text, no lettering, no logo, no watermark. Isolate cleanly on genuine transparent background. Entire horizontal loosely triangular cluster fits within image with modest 6% clear margins, balanced as a single unit, no main object cropped.

## 动物头像

使用内置 ImageGen 生成，缩放后保存为 [`public/chat-avatar-stickers.png`](public/chat-avatar-stickers.png)。生成提示词如下。

> Create one original raster sprite sheet for the avatars in a cute contemporary Chinese multi-AI chat web app. Layout geometry is essential: a 3:2 landscape sheet with a rigid 3 columns by 2 rows equal grid, one distinct isolated rounded animal head in every cell, with each head exactly centered in its cell. Centers in percent coordinates x=16.7,50,83.3 and y=25,75. Each character body/head should occupy about 66% to 72% of its cell width, with generous transparent margins, no contact or overlap between cells. Top left: lilac kitten with lavender rounded cheeks and little pointed ears. Top middle: mint-green frog with large friendly eyes and a small soft smile. Top right: butter-yellow chick with a tiny apricot beak and one rounded curl on its head. Bottom left: sky-blue bunny with two short plush upright ears, smiling. Bottom middle: a dusty coral-pink friendly small fox, cream snout, rounded ears. Bottom right: soft pink-lilac teddy bear head, cream muzzle. Style: simple charming polished 3D soft matte clay toys, friendly dot eyes, warm blush accents, iconic silhouettes highly legible at a 34 pixel thumbnail, straight-on illustration, soft studio illumination, consistent head scale, unified purple/mint/butter candy pastel colors. Just the six faces; no bodies, no platforms, no borders or badges, no text or lettering, no decorations in the empty space, no background texture. Genuine transparent background across the whole sheet and all gaps. Each animal fully in frame. This asset will be directly cropped by a program into the six equal cells.
