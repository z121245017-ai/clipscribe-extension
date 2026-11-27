(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ClipScribeExtractor = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var HTML_ENTITIES = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&#x27;': "'",
    '&apos;': "'",
    '&nbsp;': ' '
  };

  function decodeHtmlEntities(input) {
    if (!input) return '';
    return String(input)
      .replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, function (m) {
        return HTML_ENTITIES[m.toLowerCase()] || m;
      })
      .replace(/&#(\d+);/g, function (_m, dec) {
        var code = Number(dec);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : _m;
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_m, hex) {
        var code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : _m;
      });
  }

  function cleanCueText(text) {
    return decodeHtmlEntities(String(text || ''))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\r?\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseTimestampToSeconds(raw) {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) && raw >= 0 ? raw : NaN;
    }
    var str = String(raw || '').trim();
    if (!str) return NaN;
    if (/^\d+(?:\.\d+)?$/.test(str)) {
      return Number(str);
    }

    var normalized = str.replace(',', '.');
    var parts = normalized.split(':');
    if (parts.length < 2 || parts.length > 3) return NaN;

    var nums = parts.map(function (p) {
      return Number(p.trim());
    });
    if (nums.some(function (n) { return !Number.isFinite(n) || n < 0; })) {
      return NaN;
    }

    if (nums.length === 2) {
      return nums[0] * 60 + nums[1];
    }
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }

  function normalizeCueList(cues) {
    if (!Array.isArray(cues)) return [];
    var cleaned = [];
    for (var i = 0; i < cues.length; i++) {
      var item = cues[i];
      if (!item) continue;
      var startSec = parseTimestampToSeconds(item.startSec !== undefined ? item.startSec : item.start);
      var endSec = parseTimestampToSeconds(item.endSec !== undefined ? item.endSec : item.end);
      var text = cleanCueText(item.text);
      if (!Number.isFinite(startSec) || !text) continue;
      if (!Number.isFinite(endSec) || endSec < startSec) {
        endSec = startSec + 3;
      }
      cleaned.push({
        startSec: Number(startSec.toFixed(3)),
        endSec: Number(endSec.toFixed(3)),
        text: text
      });
    }

    cleaned.sort(function (a, b) {
      return a.startSec - b.startSec;
    });

    // Deduplicate identical consecutive rolling captions
    var deduped = [];
    for (var j = 0; j < cleaned.length; j++) {
      var cur = cleaned[j];
      var prev = deduped[deduped.length - 1];
      if (prev && prev.text === cur.text && Math.abs(cur.startSec - prev.startSec) < 2) {
        prev.endSec = Math.max(prev.endSec, cur.endSec);
        continue;
      }
      deduped.push(cur);
    }
    return deduped;
  }

  function parseSrt(srtText) {
    var text = String(srtText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    if (!text.trim()) return [];
    var blocks = text.trim().split(/\n{2,}/);
    var cues = [];

    for (var i = 0; i < blocks.length; i++) {
      var lines = blocks[i].split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      if (lines.length < 2) continue;

      var timeIdx = lines.findIndex(function (l) { return l.indexOf('-->') !== -1; });
      if (timeIdx === -1) continue;

      var timeParts = lines[timeIdx].split('-->');
      var startSec = parseTimestampToSeconds(timeParts[0].trim());
      var endPart = (timeParts[1] || '').trim().split(/\s+/)[0];
      var endSec = parseTimestampToSeconds(endPart);
      var cueText = lines.slice(timeIdx + 1).join(' ');
      if (Number.isFinite(startSec) && cueText) {
        cues.push({ startSec: startSec, endSec: endSec, text: cueText });
      }
    }
    return normalizeCueList(cues);
  }

  function parseVtt(vttText) {
    var text = String(vttText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    if (!text.trim()) return [];
    // Strip WEBVTT header, NOTE blocks, STYLE blocks
    var blocks = text.trim().split(/\n{2,}/);
    var cues = [];

    for (var i = 0; i < blocks.length; i++) {
      var block = blocks[i].trim();
      if (!block || /^WEBVTT\b/i.test(block) || /^NOTE\b/i.test(block) || /^STYLE\b/i.test(block)) {
        continue;
      }
      var lines = block.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var timeIdx = lines.findIndex(function (l) { return l.indexOf('-->') !== -1; });
      if (timeIdx === -1) continue;

      var timeParts = lines[timeIdx].split('-->');
      var startSec = parseTimestampToSeconds(timeParts[0].trim());
      var endPart = (timeParts[1] || '').trim().split(/\s+/)[0];
      var endSec = parseTimestampToSeconds(endPart);
      var rawCueText = lines.slice(timeIdx + 1).join(' ').replace(/<\d{1,2}:\d{2}(?::\d{2})?\.\d{3}>/g, '');
      if (Number.isFinite(startSec) && rawCueText) {
        cues.push({ startSec: startSec, endSec: endSec, text: rawCueText });
      }
    }
    return normalizeCueList(cues);
  }

  function parseYouTubeJson3(input) {
    var obj = typeof input === 'string' ? JSON.parse(input) : input;
    if (!obj || !Array.isArray(obj.events)) return [];
    var cues = [];
    for (var i = 0; i < obj.events.length; i++) {
      var ev = obj.events[i];
      if (!ev || !Array.isArray(ev.segs)) continue;
      var startSec = (Number(ev.tStartMs) || 0) / 1000;
      var durSec = (Number(ev.dDurationMs) || 3000) / 1000;
      var segText = ev.segs.map(function (s) { return s && s.utf8 ? s.utf8 : ''; }).join('');
      var cleaned = cleanCueText(segText);
      if (cleaned) {
        cues.push({
          startSec: startSec,
          endSec: startSec + durSec,
          text: cleaned
        });
      }
    }
    return normalizeCueList(cues);
  }

  function parseBilibiliJson(input) {
    var obj = typeof input === 'string' ? JSON.parse(input) : input;
    var list = Array.isArray(obj) ? obj : (obj && Array.isArray(obj.body) ? obj.body : []);
    if (!list.length) return [];
    var cues = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      var from = item.from !== undefined ? item.from : item.start;
      var to = item.to !== undefined ? item.to : item.end;
      var content = item.content !== undefined ? item.content : item.text;
      if (from === undefined || content === undefined) continue;
      cues.push({
        startSec: Number(from),
        endSec: to !== undefined ? Number(to) : Number(from) + 3,
        text: String(content)
      });
    }
    return normalizeCueList(cues);
  }

  function parseTimedTextXml(xmlText) {
    var xml = String(xmlText || '');
    if (!xml.trim()) return [];
    var cues = [];

    // <text start="12.34" dur="3.2">...</text>
    var textRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
    var match;
    while ((match = textRe.exec(xml)) !== null) {
      var attrs = match[1] || '';
      var startMatch = attrs.match(/\bstart=["']([^"']+)["']/i);
      var durMatch = attrs.match(/\bdur=["']([^"']+)["']/i);
      if (!startMatch) continue;
      var startSec = Number(startMatch[1]);
      var durSec = durMatch ? Number(durMatch[1]) : 3;
      var body = cleanCueText(decodeHtmlEntities(match[2]));
      if (Number.isFinite(startSec) && body) {
        cues.push({ startSec: startSec, endSec: startSec + durSec, text: body });
      }
    }

    // <p t="12340" d="3200">...</p> (YouTube srv3 XML)
    if (cues.length === 0) {
      var pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
      while ((match = pRe.exec(xml)) !== null) {
        var pAttrs = match[1] || '';
        var tMatch = pAttrs.match(/\bt=["']([^"']+)["']/i);
        var dMatch = pAttrs.match(/\bd=["']([^"']+)["']/i);
        if (!tMatch) continue;
        var pStart = Number(tMatch[1]) / 1000;
        var pDur = dMatch ? Number(dMatch[1]) / 1000 : 3;
        var pBody = cleanCueText(decodeHtmlEntities(match[2]));
        if (Number.isFinite(pStart) && pBody) {
          cues.push({ startSec: pStart, endSec: pStart + pDur, text: pBody });
        }
      }
    }

    return normalizeCueList(cues);
  }

  function parseTimestampedLines(rawText) {
    var lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    var cues = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var m = line.match(/^[\[(]?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)[\])]?\s*[-–—]?\s+(.+)$/);
      if (!m) continue;
      var startSec = parseTimestampToSeconds(m[1]);
      if (Number.isFinite(startSec) && m[2]) {
        cues.push({ startSec: startSec, endSec: startSec + 4, text: m[2] });
      }
    }
    return normalizeCueList(cues);
  }

  function parseAuto(rawInput) {
    if (!rawInput) return { format: 'empty', cues: [] };
    if (typeof rawInput === 'object') {
      if (Array.isArray(rawInput.events)) {
        return { format: 'youtube-json3', cues: parseYouTubeJson3(rawInput) };
      }
      if (Array.isArray(rawInput.body) || Array.isArray(rawInput)) {
        return { format: 'bilibili-json', cues: parseBilibiliJson(rawInput) };
      }
      return { format: 'unknown-json', cues: [] };
    }

    var text = String(rawInput).trim();
    if (!text) return { format: 'empty', cues: [] };

    if (text[0] === '{' || text[0] === '[') {
      try {
        var parsed = JSON.parse(text);
        return parseAuto(parsed);
      } catch (_err) {
        // Fall through to text formats
      }
    }

    if (/^WEBVTT\b/i.test(text)) {
      return { format: 'vtt', cues: parseVtt(text) };
    }
    if (/<transcript\b|<timedtext\b|<text\b[^>]*start=/i.test(text)) {
      return { format: 'xml', cues: parseTimedTextXml(text) };
    }
    if (/\d{1,2}:\d{2}:\d{2},\d{3}\s*-->/.test(text) || /\n?\d+\s*\n\d{1,2}:\d{2}/.test(text)) {
      var srtCues = parseSrt(text);
      if (srtCues.length > 0) return { format: 'srt', cues: srtCues };
    }
    if (text.indexOf('-->') !== -1) {
      var vttCues = parseVtt(text);
      if (vttCues.length > 0) return { format: 'vtt', cues: vttCues };
    }
    var lineCues = parseTimestampedLines(text);
    return { format: lineCues.length ? 'timestamped-text' : 'unknown', cues: lineCues };
  }

  function joinTextSegments(prevText, nextText) {
    if (!prevText) return nextText;
    if (!nextText) return prevText;
    // Strip overlapping prefix if rolling caption repeated tail words
    if (prevText.endsWith(nextText)) return prevText;

    var lastChar = prevText[prevText.length - 1];
    var firstChar = nextText[0];
    var isCjkBoundary = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(lastChar) &&
      /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(firstChar);

    if (isCjkBoundary) {
      return prevText + '，' + nextText;
    }
    if (/[，。！？、；：,.!?;:]$/.test(lastChar)) {
      return prevText + ' ' + nextText;
    }
    return prevText + ' ' + nextText;
  }

  function mergeCuesToParagraphs(cues, options) {
    var normalized = normalizeCueList(cues);
    if (normalized.length === 0) return [];

    var opts = options || {};
    var gapThresholdSec = typeof opts.gapThresholdSec === 'number' ? opts.gapThresholdSec : 2.5;
    var maxDurationSec = typeof opts.maxDurationSec === 'number' ? opts.maxDurationSec : 45;
    var maxChars = typeof opts.maxChars === 'number' ? opts.maxChars : 240;
    var minSentenceMergeChars = typeof opts.minSentenceMergeChars === 'number' ? opts.minSentenceMergeChars : 75;

    var paragraphs = [];
    var current = {
      index: 0,
      startSec: normalized[0].startSec,
      endSec: normalized[0].endSec,
      text: normalized[0].text,
      cueCount: 1
    };

    for (var i = 1; i < normalized.length; i++) {
      var cue = normalized[i];
      var pauseGap = cue.startSec - current.endSec;
      var spanSec = cue.startSec - current.startSec;
      var projectedLen = current.text.length + 1 + cue.text.length;
      var endsWithSentence = /[。！？.!?]["'”’）)]*$/.test(current.text);

      var shouldSplit =
        pauseGap >= gapThresholdSec ||
        spanSec >= maxDurationSec ||
        projectedLen > maxChars ||
        (endsWithSentence && current.text.length >= minSentenceMergeChars);

      if (shouldSplit) {
        paragraphs.push(current);
        current = {
          index: paragraphs.length,
          startSec: cue.startSec,
          endSec: cue.endSec,
          text: cue.text,
          cueCount: 1
        };
      } else {
        current.text = joinTextSegments(current.text, cue.text);
        current.endSec = Math.max(current.endSec, cue.endSec);
        current.cueCount += 1;
      }
    }
    paragraphs.push(current);
    return paragraphs;
  }

  function detectPlatform(url) {
    var u = String(url || '').toLowerCase();
    if (u.indexOf('youtube.com') !== -1 || u.indexOf('youtu.be') !== -1) {
      return 'youtube';
    }
    if (u.indexOf('bilibili.com') !== -1 || u.indexOf('b23.tv') !== -1) {
      return 'bilibili';
    }
    return 'generic';
  }

  function normalizeVideoUrl(url, platformHint) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    var platform = platformHint || detectPlatform(raw);

    try {
      var parsed = new URL(raw);
      if (platform === 'youtube') {
        var v = parsed.searchParams.get('v');
        if (!v && parsed.hostname.indexOf('youtu.be') !== -1) {
          v = parsed.pathname.replace(/^\/+/, '').split('/')[0];
        }
        if (!v && parsed.pathname.indexOf('/shorts/') === 0) {
          v = parsed.pathname.split('/')[2];
        }
        if (v) {
          return 'https://www.youtube.com/watch?v=' + encodeURIComponent(v);
        }
      }
      if (platform === 'bilibili') {
        var bvMatch = parsed.pathname.match(/\/video\/(BV[\w]+|av\d+)/i);
        if (bvMatch) {
          var pParam = parsed.searchParams.get('p');
          var base = 'https://www.bilibili.com/video/' + bvMatch[1];
          if (pParam && pParam !== '1') {
            return base + '?p=' + encodeURIComponent(pParam);
          }
          return base;
        }
      }
      parsed.hash = '';
      return parsed.toString();
    } catch (_err) {
      return raw;
    }
  }

  function queryFirstText(doc, selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var el = doc.querySelector(selectors[i]);
      if (el && el.textContent && el.textContent.trim()) {
        return el.textContent.trim().replace(/\s+/g, ' ');
      }
    }
    return '';
  }

  function extractMetadataFromDocument(doc, win) {
    var href = (win && win.location && win.location.href) || (doc && doc.URL) || '';
    var canonicalEl = doc.querySelector('link[rel="canonical"]');
    var canonicalHref = canonicalEl ? canonicalEl.getAttribute('href') : '';
    var effectiveUrl = canonicalHref || href;
    var platform = detectPlatform(effectiveUrl);
    if (platform === 'generic') {
      if (doc.querySelector('ytd-watch-flexy, ytd-transcript-segment-renderer, #movie_player')) {
        platform = 'youtube';
      } else if (doc.querySelector('.bpx-player-container, .bili-subtitle-item, h1.video-title, [data-bvid]')) {
        platform = 'bilibili';
      }
    }

    var title = '';
    var author = '';
    if (platform === 'youtube') {
      title = queryFirstText(doc, [
        'h1.ytd-watch-metadata yt-formatted-string',
        '#title h1',
        'h1.video-title',
        'h1'
      ]);
      author = queryFirstText(doc, [
        '#owner #channel-name a',
        'ytd-channel-name a',
        '#channel-name',
        '.channel-name'
      ]);
    } else if (platform === 'bilibili') {
      title = queryFirstText(doc, [
        'h1.video-title',
        '.video-title',
        '#viewbox_report h1',
        'h1'
      ]);
      author = queryFirstText(doc, [
        '.up-name',
        '.up-info-container .username',
        '.username',
        '.up-author'
      ]);
    } else {
      title = queryFirstText(doc, ['h1', 'title']);
      author = queryFirstText(doc, ['[rel="author"]', '.author', '.channel-name']);
    }

    if (!title) {
      var ogTitle = doc.querySelector('meta[property="og:title"]');
      title = (ogTitle && ogTitle.getAttribute('content')) || doc.title || 'Untitled Video';
    }
    title = title
      .replace(/\s*-\s*YouTube$/i, '')
      .replace(/_哔哩哔哩_bilibili$/i, '')
      .trim();

    if (!author) {
      var metaAuthor = doc.querySelector('meta[name="author"]');
      author = (metaAuthor && metaAuthor.getAttribute('content')) || 'Unknown Creator';
    }

    var videoEl = doc.querySelector('video');
    var durationSec = videoEl && Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
    var currentTimeSec = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0;

    var videoUrl = normalizeVideoUrl(effectiveUrl, platform);
    if (platform === 'youtube' && videoUrl.indexOf('youtube.com/watch') === -1) {
      var ytIdAttr = doc.querySelector('[data-video-id]');
      if (ytIdAttr) {
        videoUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(ytIdAttr.getAttribute('data-video-id'));
      }
    }
    if (platform === 'bilibili' && videoUrl.indexOf('bilibili.com/video/') === -1) {
      var bvAttr = doc.querySelector('[data-bvid]');
      if (bvAttr) {
        videoUrl = 'https://www.bilibili.com/video/' + bvAttr.getAttribute('data-bvid');
      }
    }

    return {
      title: title,
      author: author,
      platform: platform,
      videoUrl: videoUrl || effectiveUrl,
      rawUrl: href,
      durationSec: durationSec,
      currentTimeSec: currentTimeSec
    };
  }

  function extractDomTranscriptCues(doc) {
    var cues = [];

    // 1. YouTube transcript panel segments
    var ytSegments = doc.querySelectorAll('ytd-transcript-segment-renderer');
    if (ytSegments.length > 0) {
      for (var i = 0; i < ytSegments.length; i++) {
        var seg = ytSegments[i];
        var tsEl = seg.querySelector('.segment-timestamp, [class*="timestamp"]');
        var txtEl = seg.querySelector('.segment-text, yt-formatted-string.segment-text');
        if (tsEl && txtEl) {
          cues.push({
            startSec: parseTimestampToSeconds(tsEl.textContent),
            text: txtEl.textContent
          });
        }
      }
      var ytNorm = normalizeCueList(cues);
      if (ytNorm.length > 0) return { format: 'youtube-transcript-dom', cues: ytNorm };
    }

    // 2. Bilibili subtitle / AI summary list items
    var biliItems = doc.querySelectorAll(
      '.bili-subtitle-item, .subtitle-item, .bpx-player-subtitle-list-item, [data-clipscribe-cue]'
    );
    if (biliItems.length > 0) {
      for (var j = 0; j < biliItems.length; j++) {
        var el = biliItems[j];
        var startAttr = el.getAttribute('data-start') || el.getAttribute('data-time') || el.getAttribute('data-from');
        var endAttr = el.getAttribute('data-end') || el.getAttribute('data-to');
        var tsNode = el.querySelector('.subtitle-time, .time, .timestamp');
        var txtNode = el.querySelector('.subtitle-text, .text, .content');
        var startVal = startAttr !== null ? startAttr : (tsNode ? tsNode.textContent : '');
        var textVal = txtNode ? txtNode.textContent : el.textContent;
        if (tsNode && !txtNode && textVal) {
          textVal = textVal.replace(tsNode.textContent, '').trim();
        }
        var startSec = parseTimestampToSeconds(startVal);
        var endSec = endAttr !== null ? parseTimestampToSeconds(endAttr) : NaN;
        if (Number.isFinite(startSec) && textVal) {
          cues.push({ startSec: startSec, endSec: endSec, text: textVal });
        }
      }
      var biliNorm = normalizeCueList(cues);
      if (biliNorm.length > 0) return { format: 'bilibili-subtitle-dom', cues: biliNorm };
    }

    // 3. Embedded <script type="application/json" id="clipscribe-subtitles"> or similar JSON track
    var embeddedScripts = doc.querySelectorAll(
      'script[type="application/json"][data-clipscribe-subtitles], script#clipscribe-subtitles, script[type="text/vtt"], script[type="text/srt"]'
    );
    for (var s = 0; s < embeddedScripts.length; s++) {
      var parsed = parseAuto(embeddedScripts[s].textContent);
      if (parsed.cues.length > 0) {
        return parsed;
      }
    }

    // 4. HTML5 <video> TextTrack API (pre-loaded local cues or data: URI VTT)
    var videos = doc.querySelectorAll('video');
    for (var v = 0; v < videos.length; v++) {
      var tracks = videos[v].textTracks;
      if (!tracks) continue;
      for (var t = 0; t < tracks.length; t++) {
        var track = tracks[t];
        if (track && track.cues && track.cues.length > 0) {
          var trackCues = [];
          for (var c = 0; c < track.cues.length; c++) {
            trackCues.push({
              startSec: track.cues[c].startTime,
              endSec: track.cues[c].endTime,
              text: track.cues[c].text
            });
          }
          var normTrack = normalizeCueList(trackCues);
          if (normTrack.length > 0) return { format: 'html5-texttrack', cues: normTrack };
        }
      }
    }

    // 5. <track src="data:..."> inline VTT
    var trackEls = doc.querySelectorAll('video track[src^="data:"]');
    for (var k = 0; k < trackEls.length; k++) {
      var src = trackEls[k].getAttribute('src') || '';
      var commaIdx = src.indexOf(',');
      if (commaIdx !== -1) {
        var header = src.slice(0, commaIdx);
        var payload = src.slice(commaIdx + 1);
        var decoded = /;base64/i.test(header) && typeof atob === 'function'
          ? decodeURIComponent(escape(atob(payload)))
          : decodeURIComponent(payload);
        var parsedTrack = parseAuto(decoded);
        if (parsedTrack.cues.length > 0) return parsedTrack;
      }
    }

    // 6. Live caption overlay fallback (.ytp-caption-segment / .bpx-player-subtitle-panel-text)
    var liveEls = doc.querySelectorAll('.ytp-caption-segment, .bpx-player-subtitle-panel-text');
    if (liveEls.length > 0) {
      var vid = doc.querySelector('video');
      var curT = vid && Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
      var combined = Array.prototype.map.call(liveEls, function (n) { return n.textContent; }).join(' ');
      var liveNorm = normalizeCueList([{ startSec: curT, endSec: curT + 4, text: combined }]);
      if (liveNorm.length > 0) return { format: 'live-caption-dom', cues: liveNorm };
    }

    return { format: 'none', cues: [] };
  }

  function extractFromDocument(doc, win) {
    if (!doc) {
      return { ok: false, found: false, metadata: null, cues: [], sourceFormat: 'none' };
    }
    var metadata = extractMetadataFromDocument(doc, win || {});
    var extracted = extractDomTranscriptCues(doc);
    return {
      ok: true,
      found: extracted.cues.length > 0,
      metadata: metadata,
      cues: extracted.cues,
      sourceFormat: extracted.format
    };
  }

  function getBuiltInSample(kind) {
    if (kind === 'bilibili') {
      return {
        isSample: true,
        sourceFormat: 'sample-bilibili',
        metadata: {
          title: '【硬核科普】为什么本地优先（Local-First）AI 工作流正在取代云端订阅',
          author: '效率工程实验室',
          platform: 'bilibili',
          videoUrl: 'https://www.bilibili.com/video/BV1CS4y1K7Demo',
          durationSec: 320,
          currentTimeSec: 0
        },
        cues: [
          { startSec: 8, endSec: 12, text: '大家好，今天我们聊聊看长视频做笔记的痛点。' },
          { startSec: 12.2, endSec: 16.5, text: '很多同学习惯开一个 $9.99 每月的视频总结插件。' },
          { startSec: 16.8, endSec: 21, text: '但用久了就会发现三个很现实的问题。' },
          { startSec: 24, endSec: 28, text: '第一是字幕根本没法直接导出成带时间戳的 Markdown 存进 Obsidian。' },
          { startSec: 28.5, endSec: 33, text: '第二是自己填 API Key 经常遇到配额报错或网络超时。' },
          { startSec: 36, endSec: 41, text: '其实我们每天都在浏览器里免费打开着 DeepSeek、ChatGPT 和 Claude 网页版。' },
          { startSec: 41.4, endSec: 46, text: '只要把视频里的碎片字幕自动合并成可读段落，再附上一段结构化提示词。' },
          { startSec: 46.5, endSec: 52, text: '一键粘贴过去，就能零成本拿到带 [mm:ss] 跳转链接的精华笔记！' }
        ]
      };
    }

    return {
      isSample: true,
      sourceFormat: 'sample-youtube',
      metadata: {
        title: 'How Local-First Tools Beat $9.99/mo AI Wrappers (Zero API Keys)',
        author: 'ClipScribe Demo Channel',
        platform: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=ClipScribeDemo01',
        durationSec: 310,
        currentTimeSec: 0
      },
      cues: [
        { startSec: 12, endSec: 16, text: 'Welcome back! Today we are breaking down why local-first browser tools' },
        { startSec: 16.2, endSec: 20.5, text: 'consistently outperform $9.99 per month AI wrapper extensions.' },
        { startSec: 21, endSec: 25.5, text: 'First, your transcript stays inside your browser with zero external requests.' },
        { startSec: 29, endSec: 33.5, text: 'Second, fragmented two-second captions are painful to read or paste into notes.' },
        { startSec: 34, endSec: 39, text: 'By merging adjacent cues into clean paragraphs with [mm:ss] deep links,' },
        { startSec: 39.2, endSec: 44, text: 'every bullet point jumps directly back to the exact moment in the video.' },
        { startSec: 48, endSec: 53, text: 'And best of all, one click copies the transcript plus a structured summary prompt' },
        { startSec: 53.5, endSec: 58, text: 'so you can paste into your own free DeepSeek, ChatGPT, or Claude tab with zero BYOK errors.' }
      ]
    };
  }

  return {
    decodeHtmlEntities: decodeHtmlEntities,
    cleanCueText: cleanCueText,
    parseTimestampToSeconds: parseTimestampToSeconds,
    normalizeCueList: normalizeCueList,
    parseSrt: parseSrt,
    parseVtt: parseVtt,
    parseYouTubeJson3: parseYouTubeJson3,
    parseBilibiliJson: parseBilibiliJson,
    parseTimedTextXml: parseTimedTextXml,
    parseTimestampedLines: parseTimestampedLines,
    parseAuto: parseAuto,
    mergeCuesToParagraphs: mergeCuesToParagraphs,
    detectPlatform: detectPlatform,
    normalizeVideoUrl: normalizeVideoUrl,
    extractMetadataFromDocument: extractMetadataFromDocument,
    extractDomTranscriptCues: extractDomTranscriptCues,
    extractFromDocument: extractFromDocument,
    getBuiltInSample: getBuiltInSample
  };
});
