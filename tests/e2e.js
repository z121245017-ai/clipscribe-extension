'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const ZIP_PATH = path.join(ROOT, 'dist', 'clipscribe-extension-v1.0.0.zip');

function makeSilentWav(seconds = 300, sampleRate = 8000) {
  const numSamples = seconds * sampleRate;
  const buf = Buffer.alloc(44 + numSamples, 128);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples, 40);
  return buf;
}

function buildYouTubeFixtureHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Local-First Video Notes Demo - YouTube</title>
  <link rel="canonical" href="https://www.youtube.com/watch?v=ClipScribeYT99" />
  <style>
    body { font-family: sans-serif; padding: 20px; }
    video { width: 640px; height: 360px; background: #000; display: block; }
  </style>
</head>
<body>
  <ytd-watch-flexy data-video-id="ClipScribeYT99">
    <div id="title"><h1>Local-First Video Notes Demo</h1></div>
    <div id="owner"><div id="channel-name"><a href="#">ClipScribe Labs</a></div></div>
    <video id="moviePlayer" src="/sample-media.wav" controls muted preload="auto"></video>
    <div id="transcript">
      <ytd-transcript-segment-renderer>
        <div class="segment-timestamp">0:12</div>
        <div class="segment-text">Welcome to ClipScribe local subtitle extraction</div>
      </ytd-transcript-segment-renderer>
      <ytd-transcript-segment-renderer>
        <div class="segment-timestamp">0:16</div>
        <div class="segment-text">which merges fragmented captions cleanly.</div>
      </ytd-transcript-segment-renderer>
      <ytd-transcript-segment-renderer>
        <div class="segment-timestamp">4:15</div>
        <div class="segment-text">At 04:15 you can click to jump directly in the video player!</div>
      </ytd-transcript-segment-renderer>
    </div>
  </ytd-watch-flexy>
</body>
</html>`;
}

function buildBilibiliFixtureHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>B站字幕提取与时间戳跳转演示_哔哩哔哩_bilibili</title>
  <link rel="canonical" href="https://www.bilibili.com/video/BV1CS4y1K7Demo" />
  <style>
    body { font-family: sans-serif; padding: 20px; }
    video { width: 640px; height: 360px; background: #111; display: block; }
  </style>
</head>
<body>
  <div class="bpx-player-container" data-bvid="BV1CS4y1K7Demo">
    <h1 class="video-title">B站字幕提取与时间戳跳转演示</h1>
    <div class="up-name">开源效率君</div>
    <video id="biliPlayer" src="/sample-media.wav" controls muted preload="auto"></video>
    <div class="bili-subtitle-list">
      <div class="bili-subtitle-item" data-start="10" data-end="14">
        <span class="subtitle-time">00:10</span>
        <span class="subtitle-text">大家好欢迎来到 B站纯本地字幕工作流演示</span>
      </div>
      <div class="bili-subtitle-item" data-start="14.2" data-end="18">
        <span class="subtitle-time">00:14</span>
        <span class="subtitle-text">点击一键复制即可把字幕与指令贴进 DeepSeek。</span>
      </div>
      <div class="bili-subtitle-item" data-start="255" data-end="262">
        <span class="subtitle-time">04:15</span>
        <span class="subtitle-text">跳转到 04:15 查看 B站时间戳直链效果。</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildNonVideoHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>Plain Article Page</title></head>
<body><h1>普通技术文章页</h1><p>这个页面没有视频也没有字幕轨道。</p></body>
</html>`;
}

function startLocalServer(fixtures) {
  const wavBuf = makeSilentWav(300, 8000);
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      if (reqPath === '/sample-media.wav') {
        res.writeHead(200, {
          'Content-Type': 'audio/wav',
          'Content-Length': wavBuf.length,
          'Accept-Ranges': 'bytes'
        });
        res.end(wavBuf);
        return;
      }
      if (fixtures[reqPath]) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fixtures[reqPath]);
        return;
      }

      const safePath = reqPath === '/' ? '/index.html' : reqPath;
      const fullPath = path.join(ROOT, 'docs', safePath);
      if (!fullPath.startsWith(path.join(ROOT, 'docs')) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(fullPath).toLowerCase();
      const mimeMap = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.png': 'image/png'
      };
      res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function getExtensionId(context) {
  const page = await context.newPage();
  await page.goto('chrome://extensions/', { waitUntil: 'domcontentloaded' });
  const extId = await page.evaluate(() => {
    const mgr = document.querySelector('extensions-manager');
    if (!mgr || !mgr.shadowRoot) return null;
    const list = mgr.shadowRoot.querySelector('extensions-item-list');
    if (!list || !list.shadowRoot) return null;
    const items = list.shadowRoot.querySelectorAll('extensions-item');
    for (const item of items) {
      const nameEl = item.shadowRoot && item.shadowRoot.querySelector('#name');
      if (nameEl && nameEl.textContent && nameEl.textContent.includes('ClipScribe')) {
        return item.getAttribute('id');
      }
    }
    return null;
  });
  await page.close();
  assert.ok(extId, 'Failed to locate ClipScribe extension ID in chrome://extensions');
  return extId;
}

function createPopupDriver(bcdp) {
  let nextCmdId = 1;
  const pending = new Map();
  const downloads = [];
  const popupErrors = [];
  const externalRequests = [];
  let activeSessionId = null;

  bcdp.on('Target.receivedMessageFromTarget', (evt) => {
    let msg;
    try {
      msg = JSON.parse(evt.message);
    } catch {
      return;
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      } else {
        resolve(msg.result);
      }
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      popupErrors.push(JSON.stringify(msg.params.exceptionDetails));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      popupErrors.push(JSON.stringify(msg.params.args));
    } else if (msg.method === 'Network.requestWillBeSent') {
      const u = msg.params.request && msg.params.request.url;
      if (u && !u.startsWith('chrome-extension://') && !u.startsWith('data:') && !u.startsWith('blob:')) {
        externalRequests.push(u);
      }
    }
  });

  bcdp.on('Browser.downloadWillBegin', (evt) => {
    downloads.push({ guid: evt.guid, suggestedFilename: evt.suggestedFilename, done: false });
  });

  bcdp.on('Browser.downloadProgress', (evt) => {
    const entry = downloads.find((d) => d.guid === evt.guid);
    if (entry && evt.state === 'completed') {
      entry.done = true;
    }
  });

  async function sendToSession(method, params = {}) {
    const id = nextCmdId++;
    const p = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    await bcdp.send('Target.sendMessageToTarget', {
      sessionId: activeSessionId,
      message: JSON.stringify({ id, method, params })
    });
    return p;
  }

  return {
    async attachToPopup(extId, tabTargetId) {
      await bcdp.send('Extensions.triggerAction', { id: extId, targetId: tabTargetId });

      let popTarget = null;
      for (let i = 0; i < 40; i++) {
        const { targetInfos } = await bcdp.send('Target.getTargets');
        popTarget = targetInfos.find(
          (t) => t.url && t.url.startsWith(`chrome-extension://${extId}/popup.html`)
        );
        if (popTarget) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(popTarget, 'Real extension popup target did not open');

      const { sessionId } = await bcdp.send('Target.attachToTarget', {
        targetId: popTarget.targetId,
        flatten: false
      });
      activeSessionId = sessionId;
      await sendToSession('Runtime.enable');
      await sendToSession('Network.enable');
      return popTarget;
    },

    async eval(expr) {
      const res = await sendToSession('Runtime.evaluate', {
        expression: expr,
        returnByValue: true,
        awaitPromise: true
      });
      if (res.exceptionDetails) {
        throw new Error('Popup eval exception: ' + JSON.stringify(res.exceptionDetails));
      }
      return res.result ? res.result.value : undefined;
    },

    async waitForCondition(expr, timeoutMs = 10000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const ok = await this.eval(`Boolean(${expr})`);
        if (ok) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error(`Timeout waiting for popup condition: ${expr}`);
    },

    async waitForDownload(prevCount, downloadDir) {
      const start = Date.now();
      while (Date.now() - start < 10000) {
        if (downloads.length > prevCount && downloads[prevCount].done) {
          const item = downloads[prevCount];
          const filePath = path.join(downloadDir, item.guid);
          if (fs.existsSync(filePath)) {
            return { ...item, filePath };
          }
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error('Timeout waiting for popup download completion');
    },

    getErrors: () => popupErrors,
    getExternalRequests: () => externalRequests,
    getDownloadCount: () => downloads.length
  };
}

async function installClipboardSpy(popup) {
  await popup.eval(`(() => {
    window.__e2eClipboard = [];
    const origExec = document.execCommand.bind(document);
    document.execCommand = (cmd) => {
      if (cmd === 'copy') {
        const ta = document.querySelector('textarea');
        if (ta) window.__e2eClipboard.push(ta.value);
        return true;
      }
      return origExec(cmd);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      const origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = async (txt) => {
        window.__e2eClipboard.push(txt);
        try { await origWrite(txt); } catch {}
      };
    }
  })()`);
}

async function run() {
  assert.ok(fs.existsSync(ZIP_PATH), `Release zip not found at ${ZIP_PATH}`);

  const unzippedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipscribe-unzipped-'));
  execFileSync('unzip', ['-q', ZIP_PATH, '-d', unzippedDir]);

  const { server, baseUrl } = await startLocalServer({
    '/youtube-fixture.html': buildYouTubeFixtureHtml(),
    '/bilibili-fixture.html': buildBilibiliFixtureHtml(),
    '/non-video.html': buildNonVideoHtml()
  });

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipscribe-e2e-'));
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipscribe-dl-'));

  let context;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      acceptDownloads: true,
      args: [
        '--enable-unsafe-extension-debugging',
        `--disable-extensions-except=${unzippedDir}`,
        `--load-extension=${unzippedDir}`
      ]
    });

    const extId = await getExtensionId(context);
    const bcdp = await context.browser().newBrowserCDPSession();
    await bcdp.send('Browser.setDownloadBehavior', {
      behavior: 'allowAndName',
      downloadPath: downloadDir,
      eventsEnabled: true
    });

    const popup = createPopupDriver(bcdp);

    // 1. Test YouTube DOM fixture: extraction, merging, <video> seek, exports, AI prompt, Coffee modal
    const ytPage = await context.newPage();
    const ytErrors = [];
    ytPage.on('pageerror', (e) => ytErrors.push(e.message));
    await ytPage.goto(`${baseUrl}/youtube-fixture.html`, { waitUntil: 'domcontentloaded' });
    await ytPage.waitForFunction(() => document.getElementById('moviePlayer').readyState >= 1);
    await ytPage.bringToFront();

    let targetsRes = await bcdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const ytTab = targetsRes.targetInfos.find((t) => (t.url || '').includes('/youtube-fixture.html'));
    assert.ok(ytTab, 'Could not locate YouTube fixture tab');

    await popup.attachToPopup(extId, ytTab.targetId);
    await popup.waitForCondition(
      `document.getElementById('videoTitle')?.textContent?.includes('Local-First Video Notes Demo')`
    );

    const ytStats = await popup.eval(`document.getElementById('cueStatsBadge').textContent`);
    assert.ok(ytStats.includes('3 条原始字幕 → 2 段'), `Unexpected YouTube merge stats: ${ytStats}`);

    // Click [04:15] cue and verify YouTube <video> seeked to 255s and played
    await popup.eval(`document.querySelector('[data-seek="255"]').click()`);
    await popup.waitForCondition(`document.getElementById('toastBar')?.textContent?.includes('04:15')`);
    const ytVideoState = await ytPage.evaluate(() => {
      const v = document.getElementById('moviePlayer');
      return { currentTime: v.currentTime, paused: v.paused };
    });
    assert.ok(
      ytVideoState.currentTime >= 254.5 && ytVideoState.currentTime <= 258,
      `Clicking [04:15] cue must seek YouTube <video> to ~255s, got ${ytVideoState.currentTime}`
    );
    assert.equal(ytVideoState.paused, false, 'Clicking cue must invoke video.play()');

    // Verify AI Summary Prompt copy
    await installClipboardSpy(popup);
    await popup.eval(`document.getElementById('copyPromptBtn').click()`);
    await popup.waitForCondition(`document.getElementById('toastBar')?.textContent?.includes('AI 总结指令')`);
    const copiedPrompt = await popup.eval(`window.__e2eClipboard[window.__e2eClipboard.length - 1]`);
    assert.ok(copiedPrompt.includes('一句话核心结论'), 'Prompt must contain structured Chinese summary instructions');
    assert.ok(copiedPrompt.includes('[04:15] At 04:15 you can click'), 'Prompt must contain merged [04:15] transcript');

    // Verify .md, .srt, .txt downloads
    let dlCount = popup.getDownloadCount();
    await popup.eval(`document.getElementById('downloadMdBtn').click()`);
    const mdDl = await popup.waitForDownload(dlCount, downloadDir);
    assert.ok(mdDl.suggestedFilename.endsWith('.md'));
    const mdText = fs.readFileSync(mdDl.filePath, 'utf8');
    assert.ok(mdText.startsWith('---\ntitle: "Local-First Video Notes Demo"'), 'Markdown must include YAML frontmatter');
    assert.ok(
      mdText.includes('[04:15](https://www.youtube.com/watch?v=ClipScribeYT99&t=255s)'),
      'Markdown must include YouTube &t=255s deep link'
    );

    dlCount = popup.getDownloadCount();
    await popup.eval(`document.getElementById('downloadSrtBtn').click()`);
    const srtDl = await popup.waitForDownload(dlCount, downloadDir);
    assert.ok(srtDl.suggestedFilename.endsWith('.srt'));
    const srtText = fs.readFileSync(srtDl.filePath, 'utf8');
    assert.ok(srtText.includes('00:04:15,000 --> '), 'SRT must include 00:04:15,000 cue');

    dlCount = popup.getDownloadCount();
    await popup.eval(`document.getElementById('downloadTxtBtn').click()`);
    const txtDl = await popup.waitForDownload(dlCount, downloadDir);
    assert.ok(txtDl.suggestedFilename.endsWith('.txt'));

    // Verify Coffee QR modal + chrome.storage.local persistence
    await popup.eval(`document.getElementById('openCoffeeBtn').click()`);
    await popup.waitForCondition(`!document.getElementById('coffeeModal').classList.contains('hidden')`);
    const qrLoaded = await popup.eval(`(() => {
      const img = document.querySelector('#coffeeModal .qr-image');
      return Boolean(img && img.complete && img.naturalWidth > 0);
    })()`);
    assert.equal(qrLoaded, true, 'WeChat coffee QR image must render inside modal');

    await popup.eval(`document.getElementById('coffeeDonatedBtn').click()`);
    await popup.waitForCondition(`document.getElementById('coffeeModal').classList.contains('hidden')`);
    assert.equal(await popup.eval(`document.getElementById('openCoffeeBtn').textContent`), '☕ 已支持作者');

    await popup.eval(`window.close()`);
    await new Promise((r) => setTimeout(r, 200));

    // Reopen popup and verify persisted donated state
    await popup.attachToPopup(extId, ytTab.targetId);
    await popup.waitForCondition(
      `document.getElementById('openCoffeeBtn')?.textContent?.includes('已支持作者')`
    );
    await popup.eval(`window.close()`);
    await new Promise((r) => setTimeout(r, 200));

    // 2. Test Bilibili DOM fixture: extraction, seek, ?t=255 link, and SidePanel adaptive layout
    const biliPage = await context.newPage();
    const biliErrors = [];
    biliPage.on('pageerror', (e) => biliErrors.push(e.message));
    await biliPage.goto(`${baseUrl}/bilibili-fixture.html`, { waitUntil: 'domcontentloaded' });
    await biliPage.waitForFunction(() => document.getElementById('biliPlayer').readyState >= 1);
    await biliPage.bringToFront();

    targetsRes = await bcdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const biliTab = targetsRes.targetInfos.find((t) => (t.url || '').includes('/bilibili-fixture.html'));
    assert.ok(biliTab, 'Could not locate Bilibili fixture tab');

    await popup.attachToPopup(extId, biliTab.targetId);
    await popup.waitForCondition(
      `document.getElementById('platformBadge')?.textContent === 'Bilibili'`
    );

    await popup.eval(`document.querySelector('[data-seek="255"]').click()`);
    await popup.waitForCondition(`document.getElementById('toastBar')?.textContent?.includes('04:15')`);
    const biliVideoState = await biliPage.evaluate(() => {
      const v = document.getElementById('biliPlayer');
      return { currentTime: v.currentTime, paused: v.paused };
    });
    assert.ok(
      biliVideoState.currentTime >= 254.5 && biliVideoState.currentTime <= 258,
      `Clicking [04:15] cue must seek Bilibili <video> to ~255s, got ${biliVideoState.currentTime}`
    );
    assert.equal(biliVideoState.paused, false);

    await installClipboardSpy(popup);
    await popup.eval(`document.getElementById('copyMdBtn').click()`);
    await popup.waitForCondition(`document.getElementById('toastBar')?.textContent?.includes('Markdown')`);
    const biliMd = await popup.eval(`window.__e2eClipboard[window.__e2eClipboard.length - 1]`);
    assert.ok(
      biliMd.includes('[04:15](https://www.bilibili.com/video/BV1CS4y1K7Demo?t=255)'),
      'Bilibili Markdown must include ?t=255 deep link'
    );
    await popup.eval(`window.close()`);
    await new Promise((r) => setTimeout(r, 200));

    // 3. Test Non-video tab fallback & SidePanel adaptive layout
    const nonVideoPage = await context.newPage();
    await nonVideoPage.goto(`${baseUrl}/non-video.html`, { waitUntil: 'domcontentloaded' });
    await nonVideoPage.bringToFront();
    targetsRes = await bcdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const nonVideoTab = targetsRes.targetInfos.find((t) => (t.url || '').includes('/non-video.html'));
    assert.ok(nonVideoTab);

    await popup.attachToPopup(extId, nonVideoTab.targetId);
    await popup.waitForCondition(
      `!document.getElementById('sampleBanner').classList.contains('hidden') && document.querySelectorAll('.cue-item').length >= 2`
    );
    await popup.eval(`window.close()`);

    // Verify SidePanel layout rendering (mode=sidepanel at 480x820)
    const sidePanelPage = await context.newPage();
    const spErrors = [];
    sidePanelPage.on('console', (m) => { if (m.type() === 'error') spErrors.push(m.text()); });
    sidePanelPage.on('pageerror', (e) => spErrors.push(e.message));
    await sidePanelPage.setViewportSize({ width: 480, height: 820 });
    await sidePanelPage.goto(`chrome-extension://${extId}/popup.html?mode=sidepanel`, { waitUntil: 'domcontentloaded' });
    await sidePanelPage.waitForSelector('.cue-item');
    const isSidePanelClass = await sidePanelPage.evaluate(() =>
      document.documentElement.classList.contains('sidepanel-mode')
    );
    assert.equal(isSidePanelClass, true, 'SidePanel mode must apply adaptive sidepanel-mode class');
    assert.deepEqual(spErrors, [], `SidePanel errors: ${spErrors.join('; ')}`);
    await sidePanelPage.close();

    assert.deepEqual(ytErrors, [], `YouTube fixture page errors: ${ytErrors.join('; ')}`);
    assert.deepEqual(biliErrors, [], `Bilibili fixture page errors: ${biliErrors.join('; ')}`);
    assert.deepEqual(popup.getErrors(), [], `Popup console/page errors: ${popup.getErrors().join('; ')}`);
    assert.deepEqual(popup.getExternalRequests(), [], `Popup made external requests: ${popup.getExternalRequests().join('; ')}`);

    // 4. Verify docs/index.html & docs/privacy.html (0 console errors, 0 page errors, 0 external requests)
    for (const docPath of ['/index.html', '/privacy.html']) {
      const docPage = await context.newPage();
      const docErrors = [];
      const docExtReqs = [];
      docPage.on('console', (msg) => {
        if (msg.type() === 'error') docErrors.push(msg.text());
      });
      docPage.on('pageerror', (e) => docErrors.push(e.message));
      docPage.on('request', (req) => {
        const u = req.url();
        if (!u.startsWith(baseUrl) && !u.startsWith('data:') && !u.startsWith('blob:')) {
          docExtReqs.push(u);
        }
      });

      await docPage.goto(`${baseUrl}${docPath}`, { waitUntil: 'networkidle' });
      if (docPath === '/index.html') {
        const promptOut = await docPage.locator('#demoOutput').textContent();
        assert.ok(promptOut.includes('一句话核心结论'), 'Docs demo should show AI summary prompt');
        await docPage.locator('#demoMdBtn').click();
        const mdOut = await docPage.locator('#demoOutput').textContent();
        assert.ok(mdOut.includes('[04:15](https://www.youtube.com/watch?v=ClipScribeDemo01&t=255s)'));
        const qrOk = await docPage.evaluate(() => {
          const img = document.querySelector('.coffee-qr');
          return Boolean(img && img.complete && img.naturalWidth > 0);
        });
        assert.equal(qrOk, true, 'Docs coffee QR image should render cleanly');
      }

      assert.deepEqual(docErrors, [], `${docPath} had console/page errors: ${docErrors.join('; ')}`);
      assert.deepEqual(docExtReqs, [], `${docPath} made external requests: ${docExtReqs.join('; ')}`);
      await docPage.close();
    }

    console.log('E2E_ALL_PASSED: Unzipped v1.0.0 extension verified on YouTube & Bilibili DOM fixtures (<video> seek, .md/.srt/.txt, AI prompt, Coffee QR persistence, SidePanel, non-video fallback) + docs/.');
  } finally {
    if (context) await context.close();
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(downloadDir, { recursive: true, force: true });
    fs.rmSync(unzippedDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
