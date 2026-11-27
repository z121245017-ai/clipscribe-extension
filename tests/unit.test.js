'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const extractor = require(path.join(ROOT, 'src', 'extractor', 'subtitle_extractor.js'));
const exporter = require(path.join(ROOT, 'src', 'formatter', 'note_exporter.js'));

test('parses YouTube JSON3 events cleanly and removes empty segments', () => {
  const json3 = {
    events: [
      { tStartMs: 12000, dDurationMs: 3200, segs: [{ utf8: 'Hello ' }, { utf8: 'world' }] },
      { tStartMs: 15200, dDurationMs: 2800, segs: [{ utf8: '\n' }] },
      { tStartMs: 255000, dDurationMs: 4000, segs: [{ utf8: 'Key point at 4:15 &amp; beyond' }] }
    ]
  };
  const cues = extractor.parseYouTubeJson3(json3);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSec, 12);
  assert.equal(cues[0].text, 'Hello world');
  assert.equal(cues[1].startSec, 255);
  assert.equal(cues[1].text, 'Key point at 4:15 & beyond');
});

test('parses Bilibili subtitle JSON body array', () => {
  const bili = {
    body: [
      { from: 4.5, to: 8.2, content: '第一句测试' },
      { from: 255, to: 260, content: '第四分十五秒重点内容' }
    ]
  };
  const cues = extractor.parseBilibiliJson(bili);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].startSec, 4.5);
  assert.equal(cues[0].endSec, 8.2);
  assert.equal(cues[1].startSec, 255);
  assert.equal(cues[1].text, '第四分十五秒重点内容');
});

test('parses VTT with inline timestamps and deduplicates rolling captions', () => {
  const vtt = [
    'WEBVTT',
    'Kind: captions',
    '',
    '00:00:10.000 --> 00:00:12.000 align:start position:0%',
    '<c>Hello</c><00:00:10.500><c> world</c>',
    '',
    '00:00:11.000 --> 00:00:13.000',
    'Hello world',
    '',
    '00:04:15.000 --> 00:04:19.500',
    'Second segment'
  ].join('\n');
  const cues = extractor.parseVtt(vtt);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'Hello world');
  assert.equal(cues[0].endSec, 13);
  assert.equal(cues[1].startSec, 255);
});

test('parses SRT and TimedText XML accurately', () => {
  const srt = [
    '1',
    '00:00:04,500 --> 00:00:08,200',
    'Line one',
    '',
    '2',
    '00:04:15,000 --> 00:04:19,000',
    'Line two'
  ].join('\n');
  const srtCues = extractor.parseSrt(srt);
  assert.equal(srtCues.length, 2);
  assert.equal(srtCues[1].startSec, 255);

  const xml = '<transcript><text start="12.5" dur="3.1">It&#39;s local &amp; fast</text></transcript>';
  const xmlCues = extractor.parseTimedTextXml(xml);
  assert.equal(xmlCues.length, 1);
  assert.equal(xmlCues[0].text, "It's local & fast");
});

test('merges fragmented cues into readable paragraphs across pauses', () => {
  const cues = [
    { startSec: 10, endSec: 12, text: 'First short phrase' },
    { startSec: 12.2, endSec: 14.5, text: 'continues smoothly here.' },
    { startSec: 20, endSec: 23, text: 'After a long pause we start a new paragraph' },
    { startSec: 23.2, endSec: 26, text: 'and finish the thought.' }
  ];
  const merged = extractor.mergeCuesToParagraphs(cues, { gapThresholdSec: 2.5 });
  assert.equal(merged.length, 2);
  assert.equal(merged[0].startSec, 10);
  assert.equal(merged[0].text, 'First short phrase continues smoothly here.');
  assert.equal(merged[0].cueCount, 2);
  assert.equal(merged[1].startSec, 20);
  assert.equal(merged[1].cueCount, 2);
});

test('formats timestamps and builds YouTube & Bilibili deep links correctly', () => {
  assert.equal(exporter.formatTimestamp(255), '04:15');
  assert.equal(exporter.formatTimestamp(3665), '01:01:05');
  assert.equal(exporter.formatSrtTimestamp(255.5), '00:04:15,500');

  const ytLink = exporter.buildTimestampUrl('https://www.youtube.com/watch?v=abc123', 255, 'youtube');
  assert.equal(ytLink, 'https://www.youtube.com/watch?v=abc123&t=255s');

  const biliLink = exporter.buildTimestampUrl('https://www.bilibili.com/video/BV1xx411c7mD?p=2', 255, 'bilibili');
  assert.equal(biliLink, 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=255');
});

test('exports Markdown with/without YAML frontmatter, SRT, TXT, and AI summary prompt', () => {
  const meta = {
    title: 'ClipScribe "Local" Test',
    author: 'Tester',
    platform: 'youtube',
    videoUrl: 'https://www.youtube.com/watch?v=xyz789'
  };
  const items = [
    { startSec: 12, endSec: 18, text: 'Intro paragraph.' },
    { startSec: 255, endSec: 262, text: 'Main demo at 4:15.' }
  ];

  const mdWithYaml = exporter.toMarkdown(items, meta, { includeFrontmatter: true, createdDate: '2026-11-27' });
  assert.ok(mdWithYaml.startsWith('---\ntitle: "ClipScribe \\"Local\\" Test"\n'));
  assert.ok(mdWithYaml.includes('- [04:15](https://www.youtube.com/watch?v=xyz789&t=255s) Main demo at 4:15.'));

  const mdNoYaml = exporter.toMarkdown(items, meta, { includeFrontmatter: false });
  assert.ok(!mdNoYaml.startsWith('---'));
  assert.ok(mdNoYaml.includes('# ClipScribe "Local" Test'));

  const srt = exporter.toSrt(items);
  assert.ok(srt.includes('1\n00:00:12,000 --> 00:00:18,000\nIntro paragraph.'));
  assert.ok(srt.includes('2\n00:04:15,000 --> 00:04:22,000\nMain demo at 4:15.'));

  const txt = exporter.toTxt(items, meta);
  assert.ok(txt.includes('[04:15] Main demo at 4:15.'));

  const prompt = exporter.buildAiSummaryPrompt(items, meta, { lang: 'zh' });
  assert.ok(prompt.includes('一句话核心结论'));
  assert.ok(prompt.includes('[04:15] Main demo at 4:15.'));
});

test('provides offline sample fallbacks for YouTube and Bilibili', () => {
  const ytSample = extractor.getBuiltInSample('youtube');
  const biliSample = extractor.getBuiltInSample('bilibili');
  assert.equal(ytSample.isSample, true);
  assert.equal(ytSample.metadata.platform, 'youtube');
  assert.ok(ytSample.cues.length >= 5);
  assert.equal(biliSample.metadata.platform, 'bilibili');
  assert.ok(biliSample.cues.length >= 5);
});

test('manifest.json and runtime sources pass strict MV3 & zero-network audit', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '1.0.0');
  assert.ok(manifest.name.length <= 75, `Name too long: ${manifest.name.length}`);
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage', 'sidePanel']);
  assert.equal(manifest.side_panel && manifest.side_panel.default_path, 'popup.html');
  assert.ok(
    manifest.content_security_policy.extension_pages.includes("connect-src 'none'"),
    'CSP must enforce connect-src none'
  );

  const runtimeFiles = [
    'content.js',
    'popup.js',
    'popup.html',
    'src/extractor/subtitle_extractor.js',
    'src/formatter/note_exporter.js'
  ];
  const forbiddenPatterns = [
    /\bfetch\s*\(/,
    /\bXMLHttpRequest\b/,
    /\bWebSocket\b/,
    /navigator\.sendBeacon/,
    /\beval\s*\(/,
    /\bnew\s+Function\b/
  ];

  for (const rel of runtimeFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const pat of forbiddenPatterns) {
      assert.equal(pat.test(content), false, `${rel} matched forbidden pattern ${pat}`);
    }
  }
});
