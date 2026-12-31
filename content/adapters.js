(() => {
  const AD_LABEL_PATTERNS = [
    /^sponsored$/i,
    /^được tài trợ$/i,
    /^tài trợ$/i,
    /^quảng cáo$/i,
    /^ad$/i,
    /^promoted$/i,
    /^paid partnership$/i,
    /^quan hệ đối tác trả phí$/i,
    /^(sponsored|được tài trợ|tài trợ|quảng cáo|promoted)\s*[·•|\-:]/i
  ];

  function isAdLabelText(text) {
    if (typeof text !== 'string') return false;
    const normalized = text
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!normalized || normalized.length > 60) return false;
    return AD_LABEL_PATTERNS.some((re) => re.test(normalized));
  }

  function isMinimizedViewport() {
    return window.innerWidth === 0 || window.innerHeight === 0;
  }

  function isVisibleByStyle(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      style.fontSize !== '0px'
    );
  }

  function isVisible(el) {
    if (!isVisibleByStyle(el)) return false;
    if (isMinimizedViewport()) return true;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isInViewport(el) {
    if (!isVisibleByStyle(el)) return false;
    if (isMinimizedViewport()) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    // Require element to be genuinely inside the visible viewport (avoids offscreen preloaded cards peeking at edges)
    return (
      rect.top >= -4 &&
      rect.bottom <= window.innerHeight + 4 &&
      rect.left >= -4 &&
      rect.right <= window.innerWidth + 4
    );
  }

  function getViewportOverlapArea(el) {
    const rect = el.getBoundingClientRect();
    const xOverlap = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const yOverlap = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    return xOverlap * yOverlap;
  }

  function getCleanVisibleText(el) {
    if (!el) return '';
    const childSpans = el.querySelectorAll(':scope > span, :scope > b, :scope > i');
    if (childSpans.length >= 4 && childSpans.length <= 40) {
      let assembled = '';
      for (const span of childSpans) {
        const style = window.getComputedStyle(span);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.opacity === '0' ||
          style.fontSize === '0px' ||
          style.position === 'absolute'
        ) {
          continue;
        }
        const rect = span.getBoundingClientRect();
        if (!isMinimizedViewport() && (rect.width <= 0 || rect.height <= 0)) continue;
        assembled += span.textContent || '';
      }
      if (assembled.trim()) return assembled.trim();
    }

    return (el.innerText || el.textContent || '').trim();
  }

  function findBestVideo(preferredSelectors = []) {
    // Support Picture-in-Picture / Opera GX Video Popout
    if (
      document.pictureInPictureElement &&
      document.pictureInPictureElement.tagName === 'VIDEO'
    ) {
      return document.pictureInPictureElement;
    }

    for (const selector of preferredSelectors) {
      const candidates = document.querySelectorAll(selector);
      for (const video of candidates) {
        if (video.tagName === 'VIDEO' && video.readyState >= 1) {
          return video;
        }
      }
    }

    const videos = Array.from(document.querySelectorAll('video'));
    if (videos.length === 0) return null;

    const minimized = isMinimizedViewport();
    let best = null;
    let bestScore = -1;

    for (const video of videos) {
      const overlap = minimized ? 1 : getViewportOverlapArea(video);
      const isPlaying = !video.paused && !video.ended && video.readyState >= 2;
      const hasDuration = Number.isFinite(video.duration) && video.duration >= 1;

      if (!minimized && overlap === 0 && !isPlaying) continue;

      let score = 0;
      if (isPlaying) score += 1000000;
      if (hasDuration) score += 10000;
      score += overlap;

      if (score > bestScore) {
        bestScore = score;
        best = video;
      }
    }

    return best;
  }

  function hasMatchingVisibleSelector(root, selectors) {
    if (!root) return false;
    for (const selector of selectors) {
      const nodes = root.querySelectorAll(selector);
      for (const el of nodes) {
        if (isInViewport(el)) return true;
      }
    }
    return false;
  }

  /**
   * Fast TreeWalker scan across all visible text nodes inside `root` (including open Shadow DOM).
   * Catches "Được tài trợ" / "Sponsored" regardless of HTML tag or wrapper.
   */
  function hasVisibleAdTextNode(root) {
    if (!root || !document.createTreeWalker) return false;

    const scanNode = (container) => {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const raw = node.nodeValue;
        if (!raw || raw.length > 90) continue;
        if (!isAdLabelText(raw)) continue;

        const parent = node.parentElement;
        if (parent && isInViewport(parent)) {
          return true;
        }
      }

      // Pierce open shadow roots if any custom web components use them
      const elements = container.querySelectorAll('*');
      for (let i = 0; i < elements.length; i++) {
        const sr = elements[i].shadowRoot;
        if (sr && scanNode(sr)) {
          return true;
        }
      }
      return false;
    };

    return scanNode(root);
  }

  /**
   * Secondary scan for obfuscated Facebook Sponsored spans & aria-label badges.
   */
  function hasObfuscatedOrAriaAdLabel(root) {
    if (!root) return false;
    const ariaNodes = root.querySelectorAll('[aria-label]');
    for (const el of ariaNodes) {
      const aria = el.getAttribute('aria-label');
      if (aria && isAdLabelText(aria) && isInViewport(el)) {
        return true;
      }
    }

    const spanContainers = root.querySelectorAll('a, span');
    const limit = Math.min(spanContainers.length, 600);
    for (let i = 0; i < limit; i++) {
      const el = spanContainers[i];
      if (el.childElementCount < 4 || el.childElementCount > 40) continue;
      if (!isInViewport(el)) continue;
      const cleaned = getCleanVisibleText(el);
      if (cleaned && isAdLabelText(cleaned)) {
        return true;
      }
    }
    return false;
  }

  function hasVisibleAdLabelInRoot(root, checkObfuscated = false) {
    if (hasVisibleAdTextNode(root)) return true;
    if (checkObfuscated && hasObfuscatedOrAriaAdLabel(root)) return true;
    return false;
  }

  function getActiveCardRoot(video, preferredClosestSelectors = []) {
    if (video) {
      for (const selector of preferredClosestSelectors) {
        const match = video.closest(selector);
        if (match) return match;
      }
      let node = video.parentElement;
      let depth = 0;
      while (node && node !== document.body && depth < 7) {
        const rect = node.getBoundingClientRect();
        if (isMinimizedViewport() || rect.height >= window.innerHeight * 0.5) {
          return node;
        }
        node = node.parentElement;
        depth++;
      }
    }
    return document.body;
  }

  function clickFirstMatchingButton(selectors) {
    let fallbackEl = null;
    for (const selector of selectors) {
      const nodes = document.querySelectorAll(selector);
      for (const el of nodes) {
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
        if (!fallbackEl) fallbackEl = el;
        if (isVisible(el)) {
          el.click();
          return true;
        }
      }
    }
    // When tab is hidden or window minimized, DOM .click() still works even if layout rect is 0
    if (fallbackEl && (document.hidden || isMinimizedViewport())) {
      fallbackEl.click();
      return true;
    }
    return false;
  }

  function dispatchArrowDown(targetEl) {
    const targets = [targetEl, document.activeElement, document.body, document, window].filter(Boolean);
    const seen = new Set();
    const eventInit = {
      key: 'ArrowDown',
      code: 'ArrowDown',
      keyCode: 40,
      which: 40,
      bubbles: true,
      cancelable: true
    };
    let dispatched = false;
    for (const target of targets) {
      if (seen.has(target)) continue;
      seen.add(target);
      try {
        target.dispatchEvent(new KeyboardEvent('keydown', eventInit));
        target.dispatchEvent(new KeyboardEvent('keyup', eventInit));
        dispatched = true;
      } catch (_) {
        // Ignore targets that reject synthetic KeyboardEvent
      }
    }
    return dispatched;
  }

  function scrollNearestContainer(video) {
    const step = window.innerHeight || 800;
    let el = video?.parentElement || null;
    while (el && el !== document.body && el !== document.documentElement) {
      const style = window.getComputedStyle(el);
      const scrollableY = style.overflowY === 'auto' || style.overflowY === 'scroll';
      if (scrollableY && el.scrollHeight > el.clientHeight + 50) {
        el.scrollBy({
          top: el.clientHeight || step,
          behavior: 'smooth'
        });
        return true;
      }
      el = el.parentElement;
    }

    window.scrollBy({
      top: step,
      behavior: 'smooth'
    });
    return true;
  }

  const ADAPTERS = [
    {
      id: 'youtube-shorts',
      name: 'YouTube Shorts',
      isMatch(url) {
        return /^https?:\/\/(www\.|m\.)?youtube\.com\/shorts\//i.test(url);
      },
      findActiveVideo() {
        return findBestVideo([
          'ytd-reel-video-renderer[is-active] video',
          'ytd-ad-slot-renderer video',
          '#shorts-player video',
          'ytd-shorts video'
        ]);
      },
      isAdVideo(video) {
        // 1. Native YouTube player ad state class
        if (
          document.querySelector('#shorts-player.ad-showing, .html5-video-player.ad-showing, .html5-video-player.ad-interrupting')
        ) {
          return true;
        }

        // 2. Active video inside an ad slot renderer
        if (video?.closest('ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer')) {
          return true;
        }

        const activeReel = document.querySelector('ytd-reel-video-renderer[is-active]');
        if (activeReel?.hasAttribute('is-ad')) {
          return true;
        }

        // 3. Scan the full document.body (desktop YouTube can render the bottom-left
        // "Được tài trợ / Sponsored" ad card outside ytd-reel-video-renderer and ytd-shorts)
        const scanRoot = document.body;
        if (
          hasMatchingVisibleSelector(scanRoot, [
            'ytd-ad-slot-renderer',
            'ad-badge-view-model',
            'ad-button-view-model',
            'ad-avatar-lockup-card-view-model',
            'yt-ad-badge-view-model',
            'ytd-in-feed-ad-layout-renderer',
            'ytd-promoted-sparkles-web-renderer',
            'reel-ad-overlay-renderer',
            '.ytp-ad-badge',
            '.ytp-ad-text',
            '[aria-label*="My Ad Center" i]',
            '[aria-label*="Trung tâm quảng cáo" i]',
            '[aria-label*="Sponsored" i]',
            '[aria-label*="Được tài trợ" i]'
          ])
        ) {
          return true;
        }

        return hasVisibleAdLabelInRoot(scanRoot, false);
      },
      advanceNext(video) {
        const clicked = clickFirstMatchingButton([
          '#navigation-button-down button',
          'button[aria-label*="Next video" i]',
          'button[aria-label*="Video tiếp theo" i]'
        ]);
        if (clicked) return 'click-next';

        const container = document.querySelector('#shorts-container') || document.querySelector('ytd-shorts');
        if (container && container.scrollHeight > container.clientHeight + 50) {
          container.scrollBy({ top: container.clientHeight || window.innerHeight || 800, behavior: 'smooth' });
          return 'scroll-container';
        }

        dispatchArrowDown(container || video);
        return 'key-down';
      }
    },
    {
      id: 'facebook-reels',
      name: 'Facebook Reels',
      isMatch(url) {
        return /^https?:\/\/(www\.|m\.|web\.)?facebook\.com\/(reels?\b|share\/r\/)/i.test(url);
      },
      findActiveVideo() {
        return findBestVideo();
      },
      isAdVideo(video) {
        const root = getActiveCardRoot(video, ['[role="main"]', '[data-pagelet*="Reel"]']);
        if (!root) return false;

        if (
          hasMatchingVisibleSelector(root, [
            '[aria-label="Sponsored" i]',
            '[aria-label="Được tài trợ" i]',
            '[aria-label*="Why am I seeing this ad" i]',
            '[aria-label*="Tại sao tôi nhìn thấy quảng cáo này" i]',
            'a[href*="/ads/about"]',
            'a[href*="/ads/preferences"]',
            'a[href*="ad_id="]'
          ])
        ) {
          return true;
        }

        return hasVisibleAdLabelInRoot(root, true);
      },
      advanceNext(video) {
        const clicked = clickFirstMatchingButton([
          '[aria-label*="Thước phim tiếp theo" i]',
          '[aria-label*="Thẻ tiếp theo" i]',
          '[aria-label*="Next Card" i]',
          '[aria-label*="Next Reel" i]',
          '[aria-label*="Next video" i]',
          '[aria-label*="Video tiếp theo" i]',
          '[aria-label*="Reels tiếp theo" i]',
          '[role="button"][aria-label="Next" i]',
          '[role="button"][aria-label="Tiếp theo" i]'
        ]);
        if (clicked) return 'click-next';

        dispatchArrowDown(video || document.body);
        scrollNearestContainer(video);
        return 'key-and-scroll';
      }
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      isMatch(url) {
        return /^https?:\/\/(www\.|m\.)?tiktok\.com\//i.test(url);
      },
      findActiveVideo() {
        return findBestVideo();
      },
      isAdVideo(video) {
        const root = getActiveCardRoot(video, ['[data-e2e="recommend-list-item-container"]', 'article']);
        if (!root) return false;

        if (
          hasMatchingVisibleSelector(root, [
            '[data-e2e="ad-tag"]',
            '[data-e2e="browse-ad-tag"]',
            'a[href*="ads.tiktok.com"]',
            '[aria-label*="Sponsored" i]',
            '[aria-label*="Được tài trợ" i]'
          ])
        ) {
          return true;
        }

        return hasVisibleAdLabelInRoot(root, false);
      },
      advanceNext(video) {
        const clicked = clickFirstMatchingButton([
          'button[data-e2e="arrow-right"]',
          'button[aria-label*="Go to next video" i]',
          'button[aria-label*="video tiếp theo" i]',
          'button[aria-label*="Next video" i]'
        ]);
        if (clicked) return 'click-next';

        dispatchArrowDown(document.body);
        scrollNearestContainer(video);
        return 'key-and-scroll';
      }
    },
    {
      id: 'instagram-reels',
      name: 'Instagram Reels',
      isMatch(url) {
        return /^https?:\/\/(www\.)?instagram\.com\/reels?\b/i.test(url);
      },
      findActiveVideo() {
        return findBestVideo();
      },
      isAdVideo(video) {
        const root = getActiveCardRoot(video, ['article', 'section', 'main']);
        if (!root) return false;

        if (
          hasMatchingVisibleSelector(root, [
            '[aria-label="Sponsored" i]',
            '[aria-label="Được tài trợ" i]'
          ])
        ) {
          return true;
        }

        return hasVisibleAdLabelInRoot(root, false);
      },
      advanceNext(video) {
        const clicked = clickFirstMatchingButton([
          'button[aria-label*="Next" i]',
          'button[aria-label*="Tiếp" i]'
        ]);
        if (clicked) return 'click-next';

        scrollNearestContainer(video);
        dispatchArrowDown(document.body);
        return 'scroll-and-key';
      }
    }
  ];

  function getAdapterForUrl(url) {
    return ADAPTERS.find((adapter) => adapter.isMatch(url)) || null;
  }

  if (typeof window !== 'undefined') {
    window.SVASAdapters = { ADAPTERS, getAdapterForUrl, isAdLabelText };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ADAPTERS, getAdapterForUrl, isAdLabelText };
  }
})();
