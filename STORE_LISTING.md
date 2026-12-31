# Extension Store Submission Guide & Ready-to-Paste Copy

Use this guide to publish **Short Video Auto Scroll** to **Chrome Web Store**, **Microsoft Edge Add-ons (Free)**, or **Opera Add-ons (Free)** using the packaged file `dist/short-video-auto-scroll-v1.0.0.zip`.

---

## 1. Ready-to-Paste Store Form Fields

### Name
`Short Video Auto Scroll`

### Short Description (Summary — 126 chars)
`Auto-advance YouTube Shorts, Facebook Reels, TikTok & Instagram Reels without hijacking your mouse or requiring window focus.`

### Detailed Description
```text
Short Video Auto Scroll automatically moves to the next short video when playback finishes — without hijacking your mouse cursor and without requiring the browser window to stay focused.

Ideal for watching short videos on a second monitor, in split-screen mode, in background tabs, or in Picture-in-Picture / Video Popout while you work in other apps.

Key Features:
• Supports YouTube Shorts, Facebook Reels, TikTok, and Instagram Reels
• No mouse hijacking & no window focus required (pure in-tab DOM control)
• Automatically skips sponsored / promoted cards with double-skip protection
• Optional background keep-alive to prevent pages from auto-pausing when you switch tabs
• Auto-pauses advancing while you are typing a comment
• Single global On/Off switch that applies immediately without refreshing tabs
• Adjustable delay before advancing (0.0s – 3.0s) and live playback progress bar
• 100% local — no tracking, no analytics, no data collection
```

### Category
`Productivity` (or `Accessibility` / `Fun`)

### Privacy Policy URL
`https://github.com/tuan0324/short-video-auto-scroll/blob/main/PRIVACY.md`

### Homepage / Support URL
`https://github.com/tuan0324/short-video-auto-scroll`

### Single Purpose Description (Chrome Web Store Privacy tab)
```text
Automatically advances to the next short-form video when playback completes (or when a sponsored card is shown) on YouTube Shorts, Facebook Reels, TikTok, and Instagram Reels without requiring window focus or mouse input.
```

### Permission Justifications (Chrome Web Store Privacy tab)
- **`storage`**: Used only to persist the user's global On/Off toggle and preferences (advance delay, skip sponsored cards, pause while typing, background keep-alive) locally on their device.
- **`tabs`**: Used to identify supported short-video tabs, update live playback status in the popup, and broadcast On/Off state changes immediately.
- **`scripting`**: Used to inject the content script into already-open supported tabs when the user toggles the extension On/Off, so changes take effect immediately without forcing a page reload.
- **`host_permissions` (`youtube.com`, `facebook.com`, `tiktok.com`, `instagram.com`)**: Required to detect active short-video playback, read playback progress, and trigger the next video on those four supported platforms only.
- **Remote code**: `No, I am not using remote code.`

---

## 2. Step-by-Step Upload Instructions

### Option A: Microsoft Edge Add-ons (Free — $0)
1. Go to https://partner.microsoft.com/dashboard/microsoftedge/overview and sign in with a Microsoft account.
2. Click **Create new extension**.
3. Upload `dist/short-video-auto-scroll-v1.0.0.zip`.
4. Paste the Store listing text and Privacy Policy URL from Section 1 above.
5. Upload 1–2 screenshots (`1280×800`) and `icons/icon128.png` (Edge accepts `128×128` or `300×300`).
6. Click **Publish** (review usually takes 3–7 days).

### Option B: Opera Add-ons (Free — $0, works on Opera & Opera GX)
1. Go to https://addons.opera.com/developer/ and sign in with an Opera account.
2. Click **Submit an add-on** → upload `dist/short-video-auto-scroll-v1.0.0.zip`.
3. Fill in the description, screenshots, and Privacy Policy URL from Section 1.
4. Submit for review.

### Option C: Chrome Web Store ($5 one-time fee — works on Chrome, Brave, Cốc Cốc, Opera GX)
1. Go to https://chrome.google.com/webstore/devconsole and pay the one-time $5 developer registration fee (if not already registered).
2. Click **New Item** → upload `dist/short-video-auto-scroll-v1.0.0.zip`.
3. Fill in **Store listing** (description, category, 1–2 screenshots at `1280×800` or `640×400`).
4. Fill in **Privacy** (Single Purpose, Permission Justifications, Privacy Policy URL, check "No data collected").
5. Click **Submit for review** (usually approved in 1–3 days).
