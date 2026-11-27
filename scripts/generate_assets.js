'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function generateIcons(browser) {
  fs.mkdirSync(path.join(ROOT, 'icons'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'docs', 'assets'), { recursive: true });

  const sizes = [16, 48, 128];
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  for (const size of sizes) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`
      <!doctype html>
      <html>
        <body style="margin:0;padding:0;background:transparent;overflow:hidden;">
          <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
            <defs>
              <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#2563EB"/>
                <stop offset="100%" stop-color="#1E40AF"/>
              </linearGradient>
            </defs>
            <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#bg)"/>
            <rect x="20" y="24" width="88" height="52" rx="12" fill="#FFFFFF"/>
            <polygon points="56,37 56,63 78,50" fill="#2563EB"/>
            <rect x="20" y="84" width="32" height="14" rx="7" fill="#93C5FD"/>
            <rect x="58" y="84" width="50" height="14" rx="7" fill="#FFFFFF"/>
            <rect x="20" y="103" width="66" height="9" rx="4.5" fill="#DBEAFE"/>
            <circle cx="100" cy="103" r="14" fill="#0F766E" stroke="#FFFFFF" stroke-width="4"/>
            <path d="M94 103 L98.5 107.5 L107 98.5" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </body>
      </html>
    `);
    const outPath = path.join(ROOT, 'icons', `icon${size}.png`);
    await page.screenshot({ path: outPath, omitBackground: true });
  }
  await page.close();

  fs.copyFileSync(path.join(ROOT, 'icons', 'icon128.png'), path.join(ROOT, 'docs', 'assets', 'icon128.png'));
  fs.copyFileSync(path.join(ROOT, 'assets', 'wechat-coffee-light.png'), path.join(ROOT, 'docs', 'assets', 'wechat-coffee-light.png'));
  fs.copyFileSync(path.join(ROOT, 'src', 'extractor', 'subtitle_extractor.js'), path.join(ROOT, 'docs', 'assets', 'subtitle_extractor.js'));
  fs.copyFileSync(path.join(ROOT, 'src', 'formatter', 'note_exporter.js'), path.join(ROOT, 'docs', 'assets', 'note_exporter.js'));
}

async function generateStoreScreenshots(browser) {
  fs.mkdirSync(path.join(ROOT, 'store-assets'), { recursive: true });
  const iconDataUrl =
    'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'icons', 'icon128.png')).toString('base64');

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

  // Screenshot 1: Popup & SidePanel showcase
  await page.setContent(`
    <!doctype html>
    <html lang="zh-CN">
      <body style="margin:0;width:1280px;height:800px;background:linear-gradient(135deg,#EFF6FF 0%,#F8FAFC 55%,#F0FDFA 100%);font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Segoe UI',sans-serif;display:flex;align-items:center;justify-content:center;gap:48px;padding:48px;box-sizing:border-box;">
        <div style="width:560px;">
          <div style="display:inline-flex;align-items:center;gap:10px;background:#DBEAFE;color:#1D4ED8;padding:6px 14px;border-radius:999px;font-weight:700;font-size:14px;margin-bottom:18px;">
            100% 纯本地运行 · 零订阅 · 零 API Key
          </div>
          <h1 style="font-size:42px;line-height:1.2;margin:0 0 18px;color:#0F172A;">
            YouTube &amp; B站字幕<br/>一键转时间戳笔记与 AI 提示词
          </h1>
          <p style="font-size:18px;line-height:1.6;color:#475569;margin:0 0 26px;">
            自动将碎片短句合并为可读段落，点击 <code style="background:#E2E8F0;padding:2px 6px;border-radius:5px;">[04:15]</code> 瞬间跳转播放进度；一键复制字幕 + 结构化总结指令到免费 DeepSeek / ChatGPT / Claude。
          </p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:16px;">
              <div style="font-weight:700;color:#0F172A;margin-bottom:4px;">✓ 弹窗 + 侧边栏自适应</div>
              <div style="font-size:13px;color:#64748B;">400px 弹窗与 Chrome SidePanel 丝滑切换</div>
            </div>
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:16px;">
              <div style="font-weight:700;color:#0F172A;margin-bottom:4px;">✓ Markdown / SRT / TXT</div>
              <div style="font-size:13px;color:#64748B;">自带 Obsidian YAML 与 [mm:ss] 跳转深链</div>
            </div>
          </div>
        </div>

        <div style="width:410px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:18px;padding:16px;box-shadow:0 24px 60px rgba(15,23,42,0.16);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <img src="${iconDataUrl}" style="width:34px;height:34px;border-radius:8px;"/>
              <div>
                <div style="font-weight:700;font-size:16px;color:#0F172A;">ClipScribe <span style="font-size:11px;background:#EFF6FF;color:#2563EB;padding:2px 7px;border-radius:999px;border:1px solid #BFDBFE;">纯本地</span></div>
                <div style="font-size:11px;color:#64748B;">YouTube / B站字幕 · 时间戳笔记</div>
              </div>
            </div>
            <span style="background:#FFF7ED;border:1px solid #FED7AA;color:#C2410C;padding:5px 10px;border-radius:999px;font-size:11px;font-weight:600;">☕ 请作者喝咖啡</span>
          </div>
          <div style="background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:10px;">
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
              <span style="background:#FEF2F2;color:#DC2626;border:1px solid #FECACA;border-radius:999px;padding:1px 8px;font-size:10px;font-weight:700;">YouTube</span>
              <span style="font-size:11px;color:#0F766E;font-weight:600;">18 条原始字幕 → 4 段</span>
            </div>
            <div style="font-weight:700;font-size:13px;color:#0F172A;margin-bottom:4px;">How Local-First Tools Beat $9.99/mo AI Wrappers</div>
            <div style="font-size:11px;color:#64748B;">作者 / 频道：ClipScribe Engineering</div>
          </div>
          <div style="background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:10px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:8px;align-items:flex-start;background:#EFF6FF;border:1px solid #93C5FD;border-radius:8px;padding:8px;">
              <span style="background:#2563EB;color:#fff;border-radius:5px;padding:2px 6px;font-family:monospace;font-size:11px;font-weight:700;">00:12</span>
              <span style="font-size:12px;color:#1E293B;">Welcome back! Today we break down why local-first tools outperform paid AI wrappers.</span>
            </div>
            <div style="display:flex;gap:8px;align-items:flex-start;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:8px;">
              <span style="background:#EFF6FF;color:#2563EB;border:1px solid #BFDBFE;border-radius:5px;padding:2px 6px;font-family:monospace;font-size:11px;font-weight:700;">04:15</span>
              <span style="font-size:12px;color:#1E293B;">Click any timestamp to seek the video directly and export clean Markdown with deep links.</span>
            </div>
          </div>
          <div style="background:#2563EB;color:#fff;text-align:center;padding:11px;border-radius:10px;font-weight:700;font-size:14px;margin-bottom:8px;">
            一键复制字幕 + AI 总结指令
          </div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:12px;font-weight:500;">
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:7px;">下载 .md</div>
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:7px;">复制 MD</div>
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:7px;">下载 .srt</div>
            <div style="background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:7px;">下载 .txt</div>
          </div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({ path: path.join(ROOT, 'store-assets', 'screenshot-1-popup-1280x800.png') });

  // Screenshot 2: Zero-Cost Workflow Comparison
  await page.setContent(`
    <!doctype html>
    <html lang="zh-CN">
      <body style="margin:0;width:1280px;height:800px;background:#0F172A;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Segoe UI',sans-serif;display:flex;flex-direction:column;justify-content:center;padding:60px;box-sizing:border-box;">
        <div style="color:#60A5FA;font-weight:700;font-size:15px;margin-bottom:10px;">CLIPSCRIBE ZERO-COST WORKFLOW</div>
        <h1 style="font-size:40px;margin:0 0 32px;">告别 $9.99/月 视频总结订阅与 API Key 报错</h1>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;">
          <div style="background:#1E293B;border:1px solid #334155;border-radius:16px;padding:28px;">
            <div style="color:#F87171;font-weight:700;font-size:18px;margin-bottom:14px;">✗ 传统视频总结插件痛点</div>
            <ul style="margin:0;padding-left:20px;line-height:2;color:#CBD5E1;font-size:16px;">
              <li>免费额度用完就弹窗要求 $9.99/月 会员订阅</li>
              <li>自填 BYOK API Key 经常遇到配额耗尽、跨域或代理报错</li>
              <li>导出的字幕是一堆碎片短句，时间戳没有点击跳转链接</li>
              <li>必须注册登录账号，把浏览记录上传到第三方服务器</li>
            </ul>
          </div>
          <div style="background:#0F2928;border:1px solid #115E59;border-radius:16px;padding:28px;">
            <div style="color:#2DD4BF;font-weight:700;font-size:18px;margin-bottom:14px;">✓ ClipScribe 纯本地工作流</div>
            <ul style="margin:0;padding-left:20px;line-height:2;color:#E2E8F0;font-size:16px;">
              <li><strong>一键复制字幕 + AI 总结指令</strong>：直贴免费 DeepSeek / ChatGPT / Claude</li>
              <li><strong>碎片字幕智能合并</strong>：按停顿与句号重组为完整段落</li>
              <li><strong>精确 [mm:ss] 深链与跳转</strong>：YouTube <code style="color:#5EEAD4;">&amp;t=255s</code> / B站 <code style="color:#5EEAD4;">?t=255</code></li>
              <li><strong>connect-src 'none' 零网络</strong>：支持 Obsidian YAML、.srt、.txt 本地导出</li>
            </ul>
          </div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({ path: path.join(ROOT, 'store-assets', 'screenshot-2-zero-cost-1280x800.png') });

  await page.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    await generateIcons(browser);
    await generateStoreScreenshots(browser);
    console.log('Generated ClipScribe icons, docs/assets, and store-assets successfully.');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
