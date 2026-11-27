(function () {
  'use strict';

  var STORAGE_KEYS = {
    MERGE_PARAGRAPHS: 'clipscribe_merge_paragraphs',
    YAML_FRONTMATTER: 'clipscribe_yaml_frontmatter',
    COFFEE_DISMISSED: 'clipscribe_coffee_dismissed',
    COFFEE_DONATED: 'clipscribe_coffee_donated'
  };

  var state = {
    tabId: null,
    windowId: null,
    metadata: null,
    rawCues: [],
    isSample: false,
    sourceFormat: 'none',
    mergeParagraphs: true,
    yamlFrontmatter: true,
    coffeeDonated: false,
    filterText: '',
    activeCueIndex: -1
  };

  var els = {
    openSidePanelBtn: document.getElementById('openSidePanelBtn'),
    openCoffeeBtn: document.getElementById('openCoffeeBtn'),
    footerCoffeeLink: document.getElementById('footerCoffeeLink'),
    platformBadge: document.getElementById('platformBadge'),
    cueStatsBadge: document.getElementById('cueStatsBadge'),
    videoTitle: document.getElementById('videoTitle'),
    videoAuthor: document.getElementById('videoAuthor'),
    rescanBtn: document.getElementById('rescanBtn'),
    sampleBanner: document.getElementById('sampleBanner'),
    sampleBannerText: document.getElementById('sampleBannerText'),
    loadYtSampleBtn: document.getElementById('loadYtSampleBtn'),
    loadBiliSampleBtn: document.getElementById('loadBiliSampleBtn'),
    filterInput: document.getElementById('filterInput'),
    togglePasteBtn: document.getElementById('togglePasteBtn'),
    pasteDrawer: document.getElementById('pasteDrawer'),
    pasteInput: document.getElementById('pasteInput'),
    applyPasteBtn: document.getElementById('applyPasteBtn'),
    cancelPasteBtn: document.getElementById('cancelPasteBtn'),
    displayCountLabel: document.getElementById('displayCountLabel'),
    cueList: document.getElementById('cueList'),
    emptyState: document.getElementById('emptyState'),
    mergeParagraphsToggle: document.getElementById('mergeParagraphsToggle'),
    yamlFrontmatterToggle: document.getElementById('yamlFrontmatterToggle'),
    copyPromptBtn: document.getElementById('copyPromptBtn'),
    downloadMdBtn: document.getElementById('downloadMdBtn'),
    copyMdBtn: document.getElementById('copyMdBtn'),
    downloadSrtBtn: document.getElementById('downloadSrtBtn'),
    downloadTxtBtn: document.getElementById('downloadTxtBtn'),
    toastBar: document.getElementById('toastBar'),
    coffeeModal: document.getElementById('coffeeModal'),
    closeCoffeeModalBtn: document.getElementById('closeCoffeeModalBtn'),
    coffeeDonatedBtn: document.getElementById('coffeeDonatedBtn'),
    coffeeLaterBtn: document.getElementById('coffeeLaterBtn')
  };

  var toastTimer = null;

  function detectAdaptiveLayout() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'sidepanel') {
      document.documentElement.classList.add('sidepanel-mode');
      return;
    }
    try {
      if (chrome && chrome.extension && typeof chrome.extension.getViews === 'function') {
        var popups = chrome.extension.getViews({ type: 'popup' });
        if (popups.indexOf(window) === -1) {
          document.documentElement.classList.add('sidepanel-mode');
        }
      }
    } catch (_err) {
      // Fallback to viewport check
      if (window.innerWidth > 430) {
        document.documentElement.classList.add('sidepanel-mode');
      }
    }
  }

  function showToast(msg, isError) {
    if (!els.toastBar) return;
    els.toastBar.textContent = msg;
    els.toastBar.classList.toggle('error', Boolean(isError));
    els.toastBar.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toastBar.classList.add('hidden');
    }, 3400);
  }

  function storageGet(keys) {
    return new Promise(function (resolve) {
      if (!chrome || !chrome.storage || !chrome.storage.local) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, function (res) {
        resolve(res || {});
      });
    });
  }

  function storageSet(obj) {
    return new Promise(function (resolve) {
      if (!chrome || !chrome.storage || !chrome.storage.local) {
        resolve();
        return;
      }
      chrome.storage.local.set(obj, function () {
        resolve();
      });
    });
  }

  function updateCoffeeButtonState() {
    if (!els.openCoffeeBtn) return;
    if (state.coffeeDonated) {
      els.openCoffeeBtn.textContent = '☕ 已支持作者';
      els.openCoffeeBtn.classList.add('supported');
    } else {
      els.openCoffeeBtn.textContent = '☕ 请作者喝咖啡';
      els.openCoffeeBtn.classList.remove('supported');
    }
  }

  function setActionsEnabled(enabled) {
    els.copyPromptBtn.disabled = !enabled;
    els.downloadMdBtn.disabled = !enabled;
    els.copyMdBtn.disabled = !enabled;
    els.downloadSrtBtn.disabled = !enabled;
    els.downloadTxtBtn.disabled = !enabled;
  }

  function getActiveItems() {
    if (!state.rawCues || state.rawCues.length === 0) return [];
    if (state.mergeParagraphs) {
      return window.ClipScribeExtractor.mergeCuesToParagraphs(state.rawCues);
    }
    return state.rawCues.map(function (c, idx) {
      return {
        index: idx,
        startSec: c.startSec,
        endSec: c.endSec,
        text: c.text,
        cueCount: 1
      };
    });
  }

  async function seekVideoTo(seconds, index) {
    state.activeCueIndex = index;
    var items = els.cueList.querySelectorAll('.cue-item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', Number(items[i].getAttribute('data-idx')) === index);
    }

    var tsLabel = window.ClipScribeExporter.formatTimestamp(seconds);
    if (state.tabId === null || state.isSample) {
      showToast('示例模式：在真实视频页点击 [' + tsLabel + '] 将直接跳转播放');
      return;
    }

    try {
      var resp = await chrome.tabs.sendMessage(state.tabId, {
        type: 'CLIPSCRIBE_SEEK',
        seconds: seconds
      });
      if (resp && resp.ok) {
        showToast('已跳转视频至 [' + tsLabel + ']');
      } else {
        showToast((resp && resp.error) || '当前页面未找到可跳转的 <video> 播放器', true);
      }
    } catch (_err) {
      showToast('无法与当前标签页通信，请点击「重新扫描」重试', true);
    }
  }

  function renderView() {
    var meta = state.metadata || {};
    var platform = meta.platform || 'generic';
    els.platformBadge.className = 'platform-badge';
    if (platform === 'youtube') {
      els.platformBadge.classList.add('youtube');
      els.platformBadge.textContent = state.isSample ? 'YouTube 示例' : 'YouTube';
    } else if (platform === 'bilibili') {
      els.platformBadge.classList.add('bilibili');
      els.platformBadge.textContent = state.isSample ? 'Bilibili 示例' : 'Bilibili';
    } else {
      els.platformBadge.textContent = state.isSample ? '离线示例' : '本地字幕';
    }

    els.videoTitle.textContent = meta.title || '未检测到视频标题';
    els.videoAuthor.textContent = meta.author ? '作者 / 频道：' + meta.author : '';
    els.sampleBanner.classList.toggle('hidden', !state.isSample);

    var items = getActiveItems();
    els.cueStatsBadge.textContent =
      state.rawCues.length + ' 条原始字幕 → ' + items.length + ' 段';

    var kw = state.filterText.trim().toLowerCase();
    var filtered = kw
      ? items.filter(function (item) {
          return String(item.text || '').toLowerCase().indexOf(kw) !== -1;
        })
      : items;

    els.displayCountLabel.textContent =
      kw ? '匹配 ' + filtered.length + ' / ' + items.length + ' 段' : items.length + ' 段';

    els.cueList.textContent = '';
    if (filtered.length === 0) {
      els.emptyState.classList.remove('hidden');
      setActionsEnabled(items.length > 0);
      return;
    }

    els.emptyState.classList.add('hidden');
    setActionsEnabled(true);

    var frag = document.createDocumentFragment();
    for (var i = 0; i < filtered.length; i++) {
      var item = filtered[i];
      var row = document.createElement('div');
      row.className = 'cue-item' + (state.activeCueIndex === item.index ? ' active' : '');
      row.setAttribute('role', 'listitem');
      row.setAttribute('data-idx', String(item.index));

      var timeBtn = document.createElement('button');
      timeBtn.type = 'button';
      timeBtn.className = 'cue-time-btn';
      timeBtn.textContent = window.ClipScribeExporter.formatTimestamp(item.startSec);
      timeBtn.setAttribute('data-seek', String(item.startSec));
      timeBtn.title = '跳转到 ' + timeBtn.textContent;

      (function (sec, idx) {
        timeBtn.addEventListener('click', function (evt) {
          evt.stopPropagation();
          seekVideoTo(sec, idx);
        });
        row.addEventListener('click', function () {
          seekVideoTo(sec, idx);
        });
      })(item.startSec, item.index);

      var txt = document.createElement('div');
      txt.className = 'cue-text';
      txt.textContent = item.text;

      row.appendChild(timeBtn);
      row.appendChild(txt);
      frag.appendChild(row);
    }
    els.cueList.appendChild(frag);
  }

  function loadSampleDataset(kind, reasonText) {
    var sample = window.ClipScribeExtractor.getBuiltInSample(kind);
    state.metadata = sample.metadata;
    state.rawCues = sample.cues;
    state.isSample = true;
    state.sourceFormat = sample.sourceFormat;
    state.activeCueIndex = -1;
    if (reasonText) {
      els.sampleBannerText.textContent = reasonText;
    }
    renderView();
  }

  async function resolveTargetTab() {
    var params = new URLSearchParams(window.location.search);
    var explicitTabId = params.get('tabId');
    if (explicitTabId && /^\d+$/.test(explicitTabId)) {
      return { id: Number(explicitTabId), windowId: null };
    }

    if (!chrome || !chrome.tabs) return null;
    var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs && tabs.length > 0 && typeof tabs[0].id === 'number') {
      var activeUrl = String(tabs[0].url || '');
      if (activeUrl.indexOf('chrome-extension://') !== 0) {
        return { id: tabs[0].id, windowId: tabs[0].windowId, url: activeUrl };
      }
    }

    var allTabs = await chrome.tabs.query({ currentWindow: true });
    for (var i = 0; i < allTabs.length; i++) {
      var u = String(allTabs[i].url || '');
      if (u.indexOf('http://') === 0 || u.indexOf('https://') === 0 || u.indexOf('file://') === 0) {
        return { id: allTabs[i].id, windowId: allTabs[i].windowId, url: u };
      }
    }
    return null;
  }

  async function scanCurrentTab() {
    els.videoTitle.textContent = '正在扫描当前页面字幕…';
    setActionsEnabled(false);

    try {
      var tab = await resolveTargetTab();
      if (!tab) {
        loadSampleDataset('youtube', '当前标签页无可读取的网页内容，已自动载入离线示例字幕');
        return;
      }
      state.tabId = tab.id;
      state.windowId = tab.windowId;

      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['src/extractor/subtitle_extractor.js', 'content.js']
      });

      var resp = await chrome.tabs.sendMessage(tab.id, { type: 'CLIPSCRIBE_EXTRACT' });
      if (!resp || !resp.ok || !resp.data) {
        throw new Error((resp && resp.error) || '字幕读取失败');
      }

      var data = resp.data;
      if (data.found && Array.isArray(data.cues) && data.cues.length > 0) {
        state.metadata = data.metadata;
        state.rawCues = data.cues;
        state.isSample = false;
        state.sourceFormat = data.sourceFormat;
        state.activeCueIndex = -1;
        renderView();
      } else {
        var hintPlatform = data.metadata && data.metadata.platform === 'bilibili' ? 'bilibili' : 'youtube';
        loadSampleDataset(
          hintPlatform,
          '当前标签页未检测到字幕轨道（非视频页或尚未展开字幕），已载入示例字幕供体验'
        );
      }
    } catch (_err) {
      loadSampleDataset(
        'youtube',
        '当前标签页为浏览器受保护页或非视频页，已载入离线示例字幕供体验'
      );
    }
  }

  function triggerDownload(content, mimeType, filename) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
    }, 1000);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        // Fallback below
      }
    }
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_err2) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  function bindEvents() {
    els.rescanBtn.addEventListener('click', scanCurrentTab);

    if (els.openSidePanelBtn) {
      els.openSidePanelBtn.addEventListener('click', async function () {
        try {
          if (chrome && chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
            var winId = state.windowId;
            if (winId === null && chrome.windows && chrome.windows.getCurrent) {
              var curWin = await chrome.windows.getCurrent();
              winId = curWin && curWin.id;
            }
            if (typeof winId === 'number') {
              await chrome.sidePanel.open({ windowId: winId });
              window.close();
              return;
            }
          }
          showToast('当前环境暂不支持自动打开侧边栏，请在 Chrome 工具栏右键固定使用', true);
        } catch (_err) {
          showToast('打开侧边栏失败，请从 Chrome 侧边栏面板中选择 ClipScribe', true);
        }
      });
    }

    els.loadYtSampleBtn.addEventListener('click', function () {
      loadSampleDataset('youtube', '已切换至 YouTube 离线示例字幕');
    });
    els.loadBiliSampleBtn.addEventListener('click', function () {
      loadSampleDataset('bilibili', '已切换至 Bilibili 离线示例字幕');
    });

    els.filterInput.addEventListener('input', function () {
      state.filterText = els.filterInput.value || '';
      renderView();
    });

    els.togglePasteBtn.addEventListener('click', function () {
      els.pasteDrawer.classList.toggle('hidden');
      if (!els.pasteDrawer.classList.contains('hidden')) {
        els.pasteInput.focus();
      }
    });

    els.cancelPasteBtn.addEventListener('click', function () {
      els.pasteDrawer.classList.add('hidden');
    });

    els.applyPasteBtn.addEventListener('click', function () {
      var raw = els.pasteInput.value || '';
      var parsed = window.ClipScribeExtractor.parseAuto(raw);
      if (!parsed.cues || parsed.cues.length === 0) {
        showToast('未能识别粘贴内容，请粘贴 SRT / VTT / JSON / XML 或 [mm:ss] 文本', true);
        return;
      }
      state.rawCues = parsed.cues;
      state.isSample = false;
      state.sourceFormat = 'pasted-' + parsed.format;
      if (!state.metadata) {
        state.metadata = {
          title: '手动导入字幕笔记',
          author: '本地导入',
          platform: 'generic',
          videoUrl: ''
        };
      }
      state.activeCueIndex = -1;
      els.pasteDrawer.classList.add('hidden');
      renderView();
      showToast('已解析 ' + parsed.cues.length + ' 条字幕（格式：' + parsed.format + '）');
    });

    els.mergeParagraphsToggle.addEventListener('change', function () {
      state.mergeParagraphs = Boolean(els.mergeParagraphsToggle.checked);
      var payload = {};
      payload[STORAGE_KEYS.MERGE_PARAGRAPHS] = state.mergeParagraphs;
      storageSet(payload);
      renderView();
    });

    els.yamlFrontmatterToggle.addEventListener('change', function () {
      state.yamlFrontmatter = Boolean(els.yamlFrontmatterToggle.checked);
      var payload = {};
      payload[STORAGE_KEYS.YAML_FRONTMATTER] = state.yamlFrontmatter;
      storageSet(payload);
    });

    els.copyPromptBtn.addEventListener('click', async function () {
      var items = getActiveItems();
      if (items.length === 0) return;
      var promptText = window.ClipScribeExporter.buildAiSummaryPrompt(items, state.metadata, { lang: 'zh' });
      var ok = await copyToClipboard(promptText);
      if (ok) {
        showToast('已复制字幕 + AI 总结指令！可直接粘贴到 DeepSeek / ChatGPT / Claude');
      } else {
        showToast('复制失败，请检查剪贴板权限', true);
      }
    });

    els.downloadMdBtn.addEventListener('click', function () {
      var items = getActiveItems();
      if (items.length === 0) return;
      var md = window.ClipScribeExporter.toMarkdown(items, state.metadata, {
        includeFrontmatter: state.yamlFrontmatter,
        includeTimestamps: true
      });
      var filename = window.ClipScribeExporter.buildFilename(
        state.metadata && state.metadata.title,
        'md'
      );
      triggerDownload(md, 'text/markdown;charset=utf-8', filename);
      showToast('已导出 Markdown 笔记（含 [mm:ss] 跳转链接）');
    });

    els.copyMdBtn.addEventListener('click', async function () {
      var items = getActiveItems();
      if (items.length === 0) return;
      var md = window.ClipScribeExporter.toMarkdown(items, state.metadata, {
        includeFrontmatter: state.yamlFrontmatter,
        includeTimestamps: true
      });
      var ok = await copyToClipboard(md);
      if (ok) {
        showToast('已复制 Markdown 笔记到剪贴板');
      } else {
        showToast('复制失败，请检查剪贴板权限', true);
      }
    });

    els.downloadSrtBtn.addEventListener('click', function () {
      if (!state.rawCues || state.rawCues.length === 0) return;
      var srt = window.ClipScribeExporter.toSrt(state.rawCues);
      var filename = window.ClipScribeExporter.buildFilename(
        state.metadata && state.metadata.title,
        'srt'
      );
      triggerDownload(srt, 'application/x-subrip;charset=utf-8', filename);
      showToast('已导出标准 .srt 字幕文件（共 ' + state.rawCues.length + ' 条）');
    });

    els.downloadTxtBtn.addEventListener('click', function () {
      var items = getActiveItems();
      if (items.length === 0) return;
      var txt = window.ClipScribeExporter.toTxt(items, state.metadata, { includeTimestamps: true });
      var filename = window.ClipScribeExporter.buildFilename(
        state.metadata && state.metadata.title,
        'txt'
      );
      triggerDownload(txt, 'text/plain;charset=utf-8', filename);
      showToast('已导出纯文本字幕 .txt');
    });

    function openCoffeeModal() {
      els.coffeeModal.classList.remove('hidden');
    }

    function closeCoffeeModal() {
      els.coffeeModal.classList.add('hidden');
    }

    els.openCoffeeBtn.addEventListener('click', openCoffeeModal);
    els.footerCoffeeLink.addEventListener('click', openCoffeeModal);
    els.closeCoffeeModalBtn.addEventListener('click', closeCoffeeModal);

    els.coffeeModal.addEventListener('click', function (evt) {
      if (evt.target === els.coffeeModal) {
        closeCoffeeModal();
      }
    });

    els.coffeeDonatedBtn.addEventListener('click', async function () {
      state.coffeeDonated = true;
      updateCoffeeButtonState();
      var payload = {};
      payload[STORAGE_KEYS.COFFEE_DISMISSED] = true;
      payload[STORAGE_KEYS.COFFEE_DONATED] = true;
      await storageSet(payload);
      closeCoffeeModal();
      showToast('感谢你的咖啡支持，祝学习创作高效顺心！');
    });

    els.coffeeLaterBtn.addEventListener('click', async function () {
      var payload = {};
      payload[STORAGE_KEYS.COFFEE_DISMISSED] = true;
      await storageSet(payload);
      closeCoffeeModal();
    });
  }

  async function init() {
    detectAdaptiveLayout();
    var saved = await storageGet([
      STORAGE_KEYS.MERGE_PARAGRAPHS,
      STORAGE_KEYS.YAML_FRONTMATTER,
      STORAGE_KEYS.COFFEE_DONATED
    ]);
    if (typeof saved[STORAGE_KEYS.MERGE_PARAGRAPHS] === 'boolean') {
      state.mergeParagraphs = saved[STORAGE_KEYS.MERGE_PARAGRAPHS];
    }
    if (typeof saved[STORAGE_KEYS.YAML_FRONTMATTER] === 'boolean') {
      state.yamlFrontmatter = saved[STORAGE_KEYS.YAML_FRONTMATTER];
    }
    state.coffeeDonated = Boolean(saved[STORAGE_KEYS.COFFEE_DONATED]);

    els.mergeParagraphsToggle.checked = state.mergeParagraphs;
    els.yamlFrontmatterToggle.checked = state.yamlFrontmatter;
    updateCoffeeButtonState();
    bindEvents();
    await scanCurrentTab();
  }

  init();
})();
