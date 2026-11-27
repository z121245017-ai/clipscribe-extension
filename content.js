(function () {
  'use strict';

  if (window.__CLIPSCRIBE_CONTENT_INSTALLED__) {
    return;
  }
  window.__CLIPSCRIBE_CONTENT_INSTALLED__ = true;

  function findPrimaryVideo() {
    var videos = Array.prototype.slice.call(document.querySelectorAll('video'));
    if (videos.length === 0) return null;
    videos.sort(function (a, b) {
      var ra = a.getBoundingClientRect();
      var rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    return videos[0];
  }

  function showSeekBadge(seconds) {
    var id = '__clipscribe_seek_badge__';
    var existing = document.getElementById(id);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    var mins = String(Math.floor(seconds / 60)).padStart(2, '0');
    var secs = String(Math.floor(seconds % 60)).padStart(2, '0');
    var badge = document.createElement('div');
    badge.id = id;
    badge.textContent = 'ClipScribe · 已跳转至 ' + mins + ':' + secs;
    badge.style.position = 'fixed';
    badge.style.right = '20px';
    badge.style.bottom = '20px';
    badge.style.zIndex = '2147483647';
    badge.style.background = 'rgba(15, 23, 42, 0.9)';
    badge.style.color = '#f8fafc';
    badge.style.padding = '8px 14px';
    badge.style.borderRadius = '999px';
    badge.style.fontFamily = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    badge.style.fontSize = '12px';
    badge.style.fontWeight = '600';
    badge.style.boxShadow = '0 10px 24px rgba(15, 23, 42, 0.28)';
    badge.style.pointerEvents = 'none';
    document.body.appendChild(badge);
    setTimeout(function () {
      if (badge.parentNode) badge.parentNode.removeChild(badge);
    }, 1800);
  }

  chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
    if (!msg || !msg.type) return;

    if (msg.type === 'CLIPSCRIBE_EXTRACT') {
      try {
        var extractor = window.ClipScribeExtractor;
        if (!extractor) {
          sendResponse({ ok: false, error: 'Extractor not loaded' });
          return;
        }
        var data = extractor.extractFromDocument(document, window);
        sendResponse({ ok: true, data: data });
      } catch (err) {
        sendResponse({ ok: false, error: String((err && err.message) || err) });
      }
      return;
    }

    if (msg.type === 'CLIPSCRIBE_SEEK') {
      try {
        var video = findPrimaryVideo();
        var targetSec = Math.max(0, Number(msg.seconds) || 0);
        if (!video) {
          sendResponse({ ok: false, error: '当前页面未检测到 HTML5 <video> 播放器' });
          return;
        }
        video.currentTime = targetSec;
        if (typeof video.play === 'function') {
          var playRes = video.play();
          if (playRes && typeof playRes.catch === 'function') {
            playRes.catch(function () {
              // Autoplay may be blocked by browser policy; seek still succeeds.
            });
          }
        }
        showSeekBadge(targetSec);
        sendResponse({
          ok: true,
          soughtTo: targetSec,
          currentTime: video.currentTime
        });
      } catch (err2) {
        sendResponse({ ok: false, error: String((err2 && err2.message) || err2) });
      }
      return;
    }
  });
})();
