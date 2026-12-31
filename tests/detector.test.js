const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { CompletionDetector } = require('../content/detector.js');
const { getAdapterForUrl, isAdLabelText } = require('../content/adapters.js');

function test(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('triggers on explicit ended state after playback', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v1', currentTime: 0.2, duration: 10, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v1', currentTime: 8.0, duration: 10, paused: false, ended: false, now: 8800 });
  const res = d.evaluate({ videoId: 'v1', currentTime: 10.0, duration: 10, paused: true, ended: true, now: 10800 });
  assert.strictEqual(res.shouldAdvance, true);
  assert.strictEqual(res.reason, 'ended');
});

test('triggers on near-end for looping short videos', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v2', currentTime: 0.5, duration: 15, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v2', currentTime: 10.0, duration: 15, paused: false, ended: false, now: 10500 });
  const res = d.evaluate({ videoId: 'v2', currentTime: 14.7, duration: 15, paused: false, ended: false, now: 15200 });
  assert.strictEqual(res.shouldAdvance, true);
  assert.strictEqual(res.reason, 'near-end');
});

test('triggers on loop-wrap in throttled background tab', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v3', currentTime: 1.0, duration: 12, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v3', currentTime: 11.1, duration: 12, paused: false, ended: false, now: 11100 });
  const res = d.evaluate({ videoId: 'v3', currentTime: 0.2, duration: 12, paused: false, ended: false, now: 12200 });
  assert.strictEqual(res.shouldAdvance, true);
  assert.strictEqual(res.reason, 'loop-wrap');
});

test('does NOT trigger while paused by user', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v4', currentTime: 1.0, duration: 10, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v4', currentTime: 8.0, duration: 10, paused: false, ended: false, now: 8000 });
  const res = d.evaluate({ videoId: 'v4', currentTime: 9.8, duration: 10, paused: true, ended: false, now: 9800 });
  assert.strictEqual(res.shouldAdvance, false);
});

test('does NOT trigger when user rewinds mid-video', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v5', currentTime: 2.0, duration: 20, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v5', currentTime: 10.0, duration: 20, paused: false, ended: false, now: 9000 });
  const res = d.evaluate({ videoId: 'v5', currentTime: 4.0, duration: 20, paused: false, ended: false, now: 10000 });
  assert.strictEqual(res.shouldAdvance, false);
});

test('prevents double-skip during cooldown and resets on new video', () => {
  const d = new CompletionDetector();
  d.evaluate({ videoId: 'v6', currentTime: 1.0, duration: 10, paused: false, ended: false, now: 1000 });
  d.evaluate({ videoId: 'v6', currentTime: 8.0, duration: 10, paused: false, ended: false, now: 8000 });
  const first = d.evaluate({ videoId: 'v6', currentTime: 9.75, duration: 10, paused: false, ended: false, now: 9750 });
  assert.strictEqual(first.shouldAdvance, true);

  const second = d.evaluate({ videoId: 'v6', currentTime: 9.9, duration: 10, paused: false, ended: false, now: 10000 });
  assert.strictEqual(second.shouldAdvance, false);

  // Switch to next video
  d.evaluate({ videoId: 'v7', currentTime: 0.3, duration: 10, paused: false, ended: false, now: 10500 });
  d.evaluate({ videoId: 'v7', currentTime: 7.0, duration: 10, paused: false, ended: false, now: 17000 });
  const nextRes = d.evaluate({ videoId: 'v7', currentTime: 9.8, duration: 10, paused: false, ended: false, now: 19800 });
  assert.strictEqual(nextRes.shouldAdvance, true);
});

test('URL adapter matching covers 4 platforms and ignores non-short URLs', () => {
  assert.strictEqual(getAdapterForUrl('https://www.youtube.com/shorts/abc123')?.id, 'youtube-shorts');
  assert.strictEqual(getAdapterForUrl('https://www.youtube.com/watch?v=abc123'), null);

  assert.strictEqual(getAdapterForUrl('https://www.facebook.com/reel/123456')?.id, 'facebook-reels');
  assert.strictEqual(getAdapterForUrl('https://www.facebook.com/reels/123456')?.id, 'facebook-reels');
  assert.strictEqual(getAdapterForUrl('https://www.facebook.com/'), null);

  assert.strictEqual(getAdapterForUrl('https://www.tiktok.com/@user/video/123')?.id, 'tiktok');
  assert.strictEqual(getAdapterForUrl('https://www.instagram.com/reels/xyz/')?.id, 'instagram-reels');
  assert.strictEqual(getAdapterForUrl('https://www.instagram.com/reel/xyz/')?.id, 'instagram-reels');
  assert.strictEqual(getAdapterForUrl('https://www.instagram.com/explore/'), null);
});

test('recognizes Vietnamese and English ad labels without false positives', () => {
  assert.strictEqual(isAdLabelText('Sponsored'), true);
  assert.strictEqual(isAdLabelText('  Được tài trợ  '), true);
  assert.strictEqual(isAdLabelText('\u200EĐược tài trợ\u200B'), true);
  assert.strictEqual(isAdLabelText('Tài trợ'), true);
  assert.strictEqual(isAdLabelText('Sponsored · shopee.vn'), true);
  assert.strictEqual(isAdLabelText('Được tài trợ · tiktok.com'), true);
  assert.strictEqual(isAdLabelText('Quảng cáo'), true);
  assert.strictEqual(isAdLabelText('Ad'), true);
  assert.strictEqual(isAdLabelText('Paid partnership'), true);

  assert.strictEqual(isAdLabelText('Not a sponsored post about cats'), false);
  assert.strictEqual(isAdLabelText('Adventure vlog #1'), false);
  assert.strictEqual(isAdLabelText(''), false);
});

test('manifest.json is valid and all referenced files exist', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.strictEqual(manifest.manifest_version, 3);

  const referenced = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap((cs) => cs.js)
  ];

  for (const rel of referenced) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `Missing referenced file: ${rel}`);
  }
});
