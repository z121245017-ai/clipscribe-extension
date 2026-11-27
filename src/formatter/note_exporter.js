(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ClipScribeExporter = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, '0');
  }

  function pad3(n) {
    return String(Math.floor(n)).padStart(3, '0');
  }

  function formatTimestamp(seconds) {
    var total = Math.max(0, Math.floor(Number(seconds) || 0));
    var hrs = Math.floor(total / 3600);
    var mins = Math.floor((total % 3600) / 60);
    var secs = total % 60;
    if (hrs > 0) {
      return pad2(hrs) + ':' + pad2(mins) + ':' + pad2(secs);
    }
    return pad2(mins) + ':' + pad2(secs);
  }

  function formatSrtTimestamp(seconds) {
    var safe = Math.max(0, Number(seconds) || 0);
    var totalMs = Math.round(safe * 1000);
    var ms = totalMs % 1000;
    var totalSec = Math.floor(totalMs / 1000);
    var secs = totalSec % 60;
    var totalMin = Math.floor(totalSec / 60);
    var mins = totalMin % 60;
    var hrs = Math.floor(totalMin / 60);
    return pad2(hrs) + ':' + pad2(mins) + ':' + pad2(secs) + ',' + pad3(ms);
  }

  function buildTimestampUrl(videoUrl, seconds, platform) {
    var raw = String(videoUrl || '').trim();
    var sec = Math.max(0, Math.floor(Number(seconds) || 0));
    if (!raw) return '#t=' + sec;

    var inferredPlatform = platform;
    if (!inferredPlatform) {
      var lower = raw.toLowerCase();
      if (lower.indexOf('bilibili.com') !== -1 || lower.indexOf('b23.tv') !== -1) {
        inferredPlatform = 'bilibili';
      } else if (lower.indexOf('youtube.com') !== -1 || lower.indexOf('youtu.be') !== -1) {
        inferredPlatform = 'youtube';
      } else {
        inferredPlatform = 'generic';
      }
    }

    try {
      var parsed = new URL(raw);
      if (inferredPlatform === 'bilibili') {
        parsed.searchParams.set('t', String(sec));
        return parsed.toString();
      }
      parsed.searchParams.set('t', sec + 's');
      return parsed.toString();
    } catch (_err) {
      var sep = raw.indexOf('?') === -1 ? '?' : '&';
      return raw + sep + 't=' + (inferredPlatform === 'bilibili' ? String(sec) : sec + 's');
    }
  }

  function escapeYamlString(str) {
    return '"' + String(str || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ') + '"';
  }

  function buildFrontmatter(metadata, itemCount, createdDate) {
    var meta = metadata || {};
    var platform = meta.platform || 'generic';
    var dateStr = createdDate || new Date().toISOString().slice(0, 10);
    var lines = [
      '---',
      'title: ' + escapeYamlString(meta.title || 'Untitled Video'),
      'source: ' + escapeYamlString(meta.videoUrl || meta.rawUrl || ''),
      'author: ' + escapeYamlString(meta.author || 'Unknown Creator'),
      'platform: ' + escapeYamlString(platform),
      'created: ' + escapeYamlString(dateStr),
      'segments: ' + String(itemCount || 0),
      'tags:',
      '  - video-notes',
      '  - ' + (platform === 'bilibili' ? 'bilibili' : platform === 'youtube' ? 'youtube' : 'clipscribe'),
      '---'
    ];
    return lines.join('\n');
  }

  function toMarkdown(items, metadata, options) {
    var list = Array.isArray(items) ? items : [];
    var meta = metadata || {};
    var opts = options || {};
    var includeFrontmatter = opts.includeFrontmatter !== false;
    var includeTimestamps = opts.includeTimestamps !== false;

    var sections = [];
    if (includeFrontmatter) {
      sections.push(buildFrontmatter(meta, list.length, opts.createdDate));
    }

    var title = meta.title || '视频字幕笔记';
    var platformLabel = meta.platform === 'bilibili' ? 'Bilibili' : meta.platform === 'youtube' ? 'YouTube' : 'Video';
    var metaLine = '> **平台**: ' + platformLabel +
      ' | **作者**: ' + (meta.author || 'Unknown') +
      (meta.videoUrl ? ' | **原视频**: [' + meta.videoUrl + '](' + meta.videoUrl + ')' : '');

    sections.push('# ' + title + '\n\n' + metaLine);

    var bodyLines = list.map(function (item) {
      var text = String(item.text || '').trim();
      if (!text) return '';
      if (!includeTimestamps) return '- ' + text;
      var ts = formatTimestamp(item.startSec);
      var link = buildTimestampUrl(meta.videoUrl || meta.rawUrl, item.startSec, meta.platform);
      return '- [' + ts + '](' + link + ') ' + text;
    }).filter(Boolean);

    sections.push('## 字幕时间戳笔记\n\n' + bodyLines.join('\n\n'));
    return sections.join('\n\n') + '\n';
  }

  function toSrt(cues) {
    var list = Array.isArray(cues) ? cues : [];
    if (list.length === 0) return '';
    var blocks = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var start = formatSrtTimestamp(item.startSec);
      var endSec = Number.isFinite(Number(item.endSec)) && Number(item.endSec) > Number(item.startSec)
        ? Number(item.endSec)
        : Number(item.startSec) + 3;
      var end = formatSrtTimestamp(endSec);
      blocks.push(String(i + 1) + '\n' + start + ' --> ' + end + '\n' + String(item.text || '').trim());
    }
    return blocks.join('\n\n') + '\n';
  }

  function toTxt(items, metadata, options) {
    var list = Array.isArray(items) ? items : [];
    var meta = metadata || {};
    var opts = options || {};
    var includeTimestamps = opts.includeTimestamps !== false;

    var header = [
      meta.title || '视频字幕文本',
      '作者: ' + (meta.author || 'Unknown'),
      meta.videoUrl ? '链接: ' + meta.videoUrl : '',
      '----------------------------------------'
    ].filter(Boolean).join('\n');

    var lines = list.map(function (item) {
      var text = String(item.text || '').trim();
      if (!text) return '';
      return includeTimestamps ? '[' + formatTimestamp(item.startSec) + '] ' + text : text;
    }).filter(Boolean);

    return header + '\n\n' + lines.join('\n\n') + '\n';
  }

  function buildAiSummaryPrompt(items, metadata, options) {
    var list = Array.isArray(items) ? items : [];
    var meta = metadata || {};
    var opts = options || {};
    var lang = opts.lang || 'zh';

    var transcriptLines = list.map(function (item) {
      var ts = formatTimestamp(item.startSec);
      return '[' + ts + '] ' + String(item.text || '').trim();
    }).filter(Boolean).join('\n');

    if (lang === 'en') {
      return [
        'Please act as a senior research analyst and turn the following timestamped video transcript into structured, high-signal study notes.',
        '',
        'Video Info:',
        '- Title: ' + (meta.title || 'Untitled Video'),
        '- Creator: ' + (meta.author || 'Unknown'),
        '- URL: ' + (meta.videoUrl || ''),
        '',
        'Output Requirements:',
        '1. **One-Sentence TL;DR**: Core thesis and who benefits most.',
        '2. **Chapter Outline (with [mm:ss] timestamps)**: Group into logical sections with concise takeaways.',
        '3. **Key Facts, Tools & Actionable Steps**: Bullet points citing exact metrics/commands/names from the transcript.',
        '4. **Open Questions / Caveats**: Note anything mentioned briefly that needs verification. Do not invent facts outside the transcript.',
        '',
        '=== TRANSCRIPT ===',
        transcriptLines
      ].join('\n');
    }

    return [
      '请你作为一名资深技术/知识研究员，基于以下带时间戳的视频字幕原文，整理一份结构清晰、可直接归档到 Obsidian / Notion 的中文精读笔记。',
      '',
      '【视频信息】',
      '- 标题：' + (meta.title || '未命名视频'),
      '- 作者 / UP主：' + (meta.author || '未知作者'),
      '- 链接：' + (meta.videoUrl || ''),
      '',
      '【输出要求】',
      '1. **一句话核心结论（TL;DR）**：概括视频解决的核心问题与核心观点。',
      '2. **结构化章节大纲（保留 `[mm:ss]` 时间戳）**：按主题分段提炼要点，每段标注对应起始时间戳。',
      '3. **关键金句、实操步骤与工具/数据清单**：仅提炼字幕中明确出现过的数据、方法、工具或代码概念。',
      '4. **局限与待核实点**：如果视频中有未展开的假设或争议点，请单独列出；严禁编造字幕未提及的内容。',
      '',
      '【字幕原文】',
      transcriptLines
    ].join('\n');
  }

  function buildFilename(title, ext) {
    var cleanTitle = String(title || 'clipscribe-notes')
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_')
      .replace(/\s+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'clipscribe-notes';
    return cleanTitle + '.' + String(ext || 'md').replace(/^\./, '');
  }

  return {
    formatTimestamp: formatTimestamp,
    formatSrtTimestamp: formatSrtTimestamp,
    buildTimestampUrl: buildTimestampUrl,
    buildFrontmatter: buildFrontmatter,
    toMarkdown: toMarkdown,
    toSrt: toSrt,
    toTxt: toTxt,
    buildAiSummaryPrompt: buildAiSummaryPrompt,
    buildFilename: buildFilename
  };
});
