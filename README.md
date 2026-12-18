# 七岁寒假 30 天阅读 App 启动数据包

本数据包可直接放入前端项目（Vite + React / Vue / Next.js 等）的 `public/` 目录中使用，已内置：
1. **30 天完整目录 (`data/catalog.json`)**：含 4 大主题分类、30 天选题、徽章图标及解锁状态（第 1–2 天为 `ready`，第 3–30 天为 `coming_soon`）。
2. **前 2 天完整文章 (`data/articles/day-01.json`, `day-02.json`)**：逐字拆分汉字与标准带声调拼音（已人工校对多音字），支持一键开关拼音。
3. **前 2 天全部 6 张高清插图 (`public/media/day-01/`, `day-02/`)**：16:9 统一水彩绘本风格，已压缩优化，可直接加载。

---

## 目录结构建议

```text
your-app/
└── public/
    ├── data/
    │   ├── catalog.json          # 30天目录与分类配置
    │   └── articles/
    │       ├── day-01.json       # 第1天文章（章鱼）
    │       └── day-02.json       # 第2天文章（超市的牛奶）
    └── media/
        ├── day-01/
        │   ├── cover.jpg         # 拧瓶盖（也是视频封面 poster）
        │   ├── scene-01.mp4      # <-- 请把聊天中生成的章鱼小视频下载后改名放这里
        │   ├── scene-02.jpg      # 钻岩石小洞
        │   └── scene-03.jpg      # 变色伪装
        └── day-02/
            ├── cover.jpg         # 超市全景
            ├── scene-02.jpg      # 零食玩具货架
            └── scene-03.jpg      # 收银台糖果区
```

---

## 数据结构说明

### 1. 逐字拼音渲染 (`tokens`)
每个文本字段都包含 `text`（纯文本，适合语音朗读 TTS）和 `tokens`（逐字拼音数组，适合 `<ruby>` 渲染）：

```json
{
  "text": "海洋里的章鱼",
  "tokens": [
    { "c": "海", "p": "hǎi" },
    { "c": "洋", "p": "yáng" },
    { "c": "里", "p": "lǐ" },
    { "c": "的", "p": "de" },
    { "c": "章", "p": "zhāng" },
    { "c": "鱼", "p": "yú" }
  ]
}
```

前端渲染示例（支持一键开关拼音 `showPinyin`）：
```tsx
{tokens.map((t, i) =>
  t.p ? (
    <ruby key={i} className="mx-[1px]">
      {t.c}
      {showPinyin && <rt className="text-xs text-slate-500">{t.p}</rt>}
    </ruby>
  ) : (
    <span key={i}>{t.c}</span>
  )
)}
```

### 2. 图文混排与小视频 (`blocks`)
`blocks` 数组按顺序排列，包含 3 种类型：
- `paragraph`：正文段落
- `subheading`：小标题
- `media`：插图或短视频位
  - `mediaKind: "video_or_image"`：优先展示 `imageUrl` 作为封面，点击后播放 `videoUrl`（静音循环），如果视频文件未放入则自动降级显示静态插图。
  - `mediaKind: "image"`：纯静态插图。

---

## 在反重力中建项目的参考 Prompt

你可以直接把本数据包解压放进项目，然后把下面这段话发给 AI 帮搭架子：

> 我想做一个给 7 岁孩子用的寒假 30 天中文阅读 PWA（适配 iPad 横竖屏和手机），数据结构和前两天素材已经在 `public/data/` 和 `public/media/` 下。请帮我用 React + Tailwind CSS 搭建：
> 1. 首页展示 30 天阅读地图/卡片墙，按 `catalog.json` 渲染分类筛选和 30 天打卡徽章进度，`coming_soon` 的天数灰显提示“敬请期待”。
> 2. 阅读页按 `articles/day-XX.json` 渲染图文内容：支持顶部一键开关拼音（`<ruby>` 排版，字号宽敞护眼）、调节字号、点击每段右侧喇叭按钮调用浏览器中文语音朗读（Web Speech API）。
> 3. 对于带 `videoUrl` 的插图，默认显示 `imageUrl` 封面并在右下角加一个“让画面动起来”小按钮，点击后无缝静音循环播放短视频（若视频不存在则隐藏按钮）。
> 4. 文末展示“冷知识”卡片和“亲子思考题”，底部有“今日阅读打卡”按钮，点击后点亮该天徽章并持久化保存进度。
