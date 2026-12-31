# Short Video Auto Scroll

**English** | [Tiếng Việt](README.vi.md)

A lightweight Manifest V3 browser extension that **automatically advances to the next short video** when playback finishes or when an ad appears — **without hijacking your mouse** and **without requiring window focus**. Works reliably across unfocused split-screen/dual-monitor windows, background tabs, minimized windows, and Picture-in-Picture / Video Popout.

## Features

- **Supports 4 short-video platforms**:
  - YouTube Shorts (`youtube.com/shorts/*`)
  - Facebook Reels (`facebook.com/reel/*`, `facebook.com/reels/*`)
  - TikTok (`tiktok.com/*`)
  - Instagram Reels (`instagram.com/reels/*`, `instagram.com/reel/*`)
- **No mouse hijacking & no focus required**: Advances videos purely through in-tab DOM APIs (`.click()`, `scrollBy`, synthetic internal events), leaving your cursor and active window untouched.
- **Auto-Skip Ads (`Sponsored` / `Được tài trợ` / `Quảng cáo`)**: Detects sponsored cards (including YouTube Shorts companion ad cards and Facebook obfuscated labels) and skips them automatically with double-skip protection.
- **Background tab, minimized window & Picture-in-Picture support**: Combines a local timer, Web Worker, extension heartbeat, and an optional `MAIN`-world visibility guard so sites do not auto-pause playback when you switch tabs or use Video Popout (e.g., Opera GX PiP).
- **Single global On/Off toggle**: Turn it on once and it applies immediately across all supported tabs without needing to refresh the page.
- **Customizable controls**:
  - Adjustable advance delay (`0.0s – 3.0s`).
  - Auto-pause advancing while typing a comment.
  - Live playback progress bar and skipped-ad counter in the popup.

## Installation (Chrome / Edge / Brave / Opera GX / Cốc Cốc)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/tuan0324/short-video-auto-scroll.git
   ```
2. Open your browser's Extensions page:
   - Chrome / Brave / Cốc Cốc: `chrome://extensions`
   - Microsoft Edge: `edge://extensions`
   - Opera / Opera GX: `opera://extensions`
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `short-video-auto-scroll` folder.
5. Pin **Short Video Auto Scroll** to your toolbar and toggle it **ON** once.

## Project Structure

```text
short-video-auto-scroll/
├── manifest.json               # Manifest V3 configuration
├── background.js               # Global state, ON badge, heartbeat & auto-injection
├── content/
│   ├── visibility-guard.js     # MAIN-world visibility guard for background playback
│   ├── detector.js             # Video completion detector (ended / near-end / loop-wrap)
│   ├── adapters.js             # Platform adapters, ad detection & next-video triggers
│   └── controller.js           # Playback loop, anti-double-skip cooldown & ad skipping
├── popup/
│   ├── popup.html              # Popup UI markup
│   ├── popup.css               # Dark glassmorphism styles
│   └── popup.js                # Popup controller & live status updates
├── icons/                      # PNG icons (16, 48, 128)
└── tests/
    └── detector.test.js        # Zero-dependency Node.js unit tests
```

## Running Tests

Requires Node.js >= 18:

```bash
node tests/detector.test.js
```

## License

MIT
