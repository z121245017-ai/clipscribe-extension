# ClipScribe — Copy YouTube & Bilibili Subtitles & Timestamp Notes

> **100% Local-First · Zero $9.99/mo Subscriptions · Zero API Keys · SidePanel + Popup**

ClipScribe 是一款纯粹本地运行的 Chrome 扩展（Manifest V3），专为 YouTube 与 B站视频学习者、内容创作者与 Obsidian/Notion 笔记用户打造：

- **告别 $9.99/月订阅与 BYOK API Key 报错**：内置「一键复制字幕 + AI 总结指令」，直接粘贴到你已经免费打开的 DeepSeek / ChatGPT / Claude 网页版即可获得高质量结构化总结。
- **碎片字幕智能合并**：自动去重并按停顿与句号将 2~3 秒碎片字幕合并为可读段落。
- **可点击时间戳深链与视频寻址**：弹窗或 Chrome 侧边栏中点击任意 `[mm:ss]` 时间戳即可直接控制页面 `<video>` 跳转播放；导出的 Markdown 自动生成 YouTube (`&t=255s`) 与 Bilibili (`?t=255`) 直达链接。
- **多格式本地导出**：支持带 Obsidian / Notion YAML Frontmatter 的 `.md`、标准 `.srt`、纯文本 `.txt`，并支持直接粘贴 SRT / VTT / YouTube JSON3 / B站 JSON / TimedText XML 解析。
- **严格隐私隔离**：仅申请 `activeTab`、`scripting`、`storage`、`sidePanel`，强制 `connect-src 'none'`，零外部网络请求。

## 下载与安装

1. 前往 [GitHub Releases v1.0.0](https://github.com/z121245017-ai/clipscribe-extension/releases/download/v1.0.0/clipscribe-extension-v1.0.0.zip) 下载并解压 `clipscribe-extension-v1.0.0.zip`。
2. 打开 Chrome 地址栏输入 `chrome://extensions/`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的目录即可使用（支持工具栏弹窗与 Chrome 侧边栏）。

## 本地开发与测试

```bash
# 运行 Node 单元测试
/Users/zhufan/.local/share/today-node/bin/node --test tests/unit.test.js

# 运行 Playwright Chromium 扩展端到端测试（基于 dist/clipscribe-extension-v1.0.0.zip 解压包）
NODE_PATH=/Users/zhufan/Code/today-qa/web-e2e/node_modules /Users/zhufan/.local/share/today-node/bin/node tests/e2e.js
```

## 在线体验与隐私政策

- 在线演示页：[https://z121245017-ai.github.io/clipscribe-extension/](https://z121245017-ai.github.io/clipscribe-extension/)
- 隐私政策：[https://z121245017-ai.github.io/clipscribe-extension/privacy.html](https://z121245017-ai.github.io/clipscribe-extension/privacy.html)
