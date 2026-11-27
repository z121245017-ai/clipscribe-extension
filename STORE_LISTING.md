# Chrome Web Store Listing (ASO Ready)

## Extension Name (<= 75 chars)
`ClipScribe - Copy YouTube & Bilibili Subtitles & Timestamp Notes` (64 chars)

## Short Description (EN, <= 132 chars)
`100% local YouTube & Bilibili subtitle extractor. Merge captions, jump via [mm:ss] links, export MD/SRT/TXT & AI summary prompts.` (130 chars)

## Short Description (ZH-CN, <= 132 chars)
`免费纯本地 YouTube/B站字幕提取器！碎片字幕自动合并为段落，点击 [mm:ss] 跳转播放，一键导出 Markdown/SRT 或复制 AI 总结指令。`

## Detailed Description (EN)
Tired of $9.99/mo AI video summarizer paywalls, broken BYOK API keys, or messy 2-second caption fragments?

**ClipScribe** is a 100% local-first Chrome Extension (Popup + SidePanel) built for learners, researchers, and Obsidian/Notion power users:

- **One-Click Subtitles + AI Summary Prompt**: Copies the merged, timestamped transcript together with a structured prompt so you can paste straight into your own free DeepSeek, ChatGPT, or Claude web tab — zero subscriptions, zero API key failures.
- **YouTube & Bilibili Subtitle Extraction**: Parses transcript panels, HTML5 `<track>` cues, YouTube JSON3 / TimedText XML, Bilibili subtitle JSON, VTT, and SRT completely offline.
- **Smart Paragraph Merging & Click-to-Seek**: Combines fragmented short captions into clean paragraphs with `[mm:ss]` jump links (`&t=255s` on YouTube, `?t=255` on Bilibili). Clicking any cue seeks your video player directly!
- **Obsidian & Notion Ready**: Export `.md` with optional YAML Frontmatter, `.srt`, or `.txt`.
- **Zero Network Requests**: Strict `connect-src 'none'` CSP. Your watching history and transcripts never leave your browser.

## Detailed Description (ZH-CN)
还在为视频总结插件的 **$9.99/月会员墙**、**BYOK API Key 额度报错**，或者导出一堆无法阅读的 **2 秒碎片字幕** 头疼吗？

**ClipScribe** 是一款 100% 纯本地运行、同时支持 **弹窗 (400px)** 与 **Chrome 侧边栏 (SidePanel)** 的视频字幕与笔记工具：
- **一键复制字幕 + AI 总结指令**：自动附带结构化精读 Prompt，直接粘贴到免费的 DeepSeek / ChatGPT / Claude 网页版即可生成高质量总结。
- **YouTube & B站双平台适配**：支持读取字幕面板、内嵌字幕轨道及手动粘贴 SRT / VTT / JSON3 / B站 JSON / XML。
- **碎片合并 + 点击跳转**：按停顿与句号合并成可读段落；点击任意 `[mm:ss]` 时间戳即可跳转视频进度，导出笔记自带深链。
- **多格式导出**：支持 Obsidian/Notion YAML Markdown (`.md`)、`.srt` 与 `.txt`。

## Permission Justifications
- `activeTab`: Reads the currently active tab only when the user opens ClipScribe.
- `scripting`: Injects the local subtitle extractor & video seek handler (`src/extractor/subtitle_extractor.js`, `content.js`) into the active tab.
- `storage`: Saves user toggle preferences (paragraph merge, YAML frontmatter, coffee card state) in `chrome.storage.local`.
- `sidePanel`: Enables docking ClipScribe beside YouTube or Bilibili videos in Chrome SidePanel.

## Privacy Disclosures
- Single purpose: Extract local video subtitles/transcripts, jump video timestamps, and export notes or copy prompts locally.
- Zero data collection, zero analytics, zero remote servers (`connect-src 'none'`).
