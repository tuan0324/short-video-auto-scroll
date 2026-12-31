(() => {
  if (window.__SVAS_CONTROLLER__) return;
  window.__SVAS_CONTROLLER__ = true;

  const { CompletionDetector } = window.SVASDetector;
  const { getAdapterForUrl } = window.SVASAdapters;

  const state = {
    enabled: false,
    settings: {
      delayMs: 300,
      keepAliveHidden: true,
      pauseWhenTyping: true,
      skipAds: true
    },
    adsSkipped: 0,
    currentlyAd: false,
    lastSkippedAdId: null,
    lastAdSkipAt: 0,
    lastAdvanceMethod: null,
    lastAdvanceAt: 0,
    pendingAdvanceTimer: null
  };

  const detector = new CompletionDetector();
  const videoElementIds = new WeakMap();
  let nextVideoElemId = 1;

  let localTimer = null;
  let workerTimer = null;
  let heartbeatPort = null;
  let heartbeatReconnectTimer = null;
  let boundVideo = null;

  function getVideoId(video) {
    if (!video) return null;
    if (!videoElementIds.has(video)) {
      videoElementIds.set(video, nextVideoElemId++);
    }
    const elemId = videoElementIds.get(video);
    const srcPart = video.currentSrc || video.src || `el-${elemId}`;
    return `${location.pathname}::${elemId}::${srcPart}`;
  }

  function isUserTyping() {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (active.isContentEditable) return true;
    if (active.getAttribute('role') === 'textbox') return true;
    return false;
  }

  function syncKeepAliveFlag() {
    const active = state.enabled && state.settings.keepAliveHidden && Boolean(getAdapterForUrl(location.href));
    if (document.documentElement) {
      document.documentElement.dataset.svasKeepAlive = active ? '1' : '0';
    }
  }

  function cancelPendingAdvance() {
    if (state.pendingAdvanceTimer) {
      clearTimeout(state.pendingAdvanceTimer);
      state.pendingAdvanceTimer = null;
    }
  }

  function bindVideoListeners(video) {
    if (boundVideo === video) return;
    if (boundVideo) {
      boundVideo.removeEventListener('ended', handleVideoEnded);
      boundVideo.removeEventListener('timeupdate', handleVideoTick);
    }
    boundVideo = video;
    if (boundVideo) {
      boundVideo.addEventListener('ended', handleVideoEnded);
      boundVideo.addEventListener('timeupdate', handleVideoTick);
    }
  }

  function handleVideoEnded() {
    evaluateCurrentVideo(true);
  }

  function handleVideoTick() {
    evaluateCurrentVideo(false);
  }

  function triggerAdvance(adapter, video) {
    cancelPendingAdvance();
    const delay = Math.max(0, Number(state.settings.delayMs) || 0);

    const run = () => {
      state.pendingAdvanceTimer = null;
      if (!state.enabled) return;
      if (state.settings.pauseWhenTyping && isUserTyping()) return;

      const currentAdapter = getAdapterForUrl(location.href);
      if (!currentAdapter || currentAdapter.id !== adapter.id) return;

      const method = currentAdapter.advanceNext(video);
      state.lastAdvanceMethod = method;
      state.lastAdvanceAt = Date.now();
    };

    if (delay === 0) {
      run();
    } else {
      state.pendingAdvanceTimer = setTimeout(run, delay);
    }
  }

  function evaluateCurrentVideo(forceEnded = false) {
    if (!chrome.runtime?.id) {
      stopTimers();
      return;
    }
    if (!state.enabled) return;

    const adapter = getAdapterForUrl(location.href);
    syncKeepAliveFlag();
    if (!adapter) {
      bindVideoListeners(null);
      return;
    }

    if (state.settings.pauseWhenTyping && isUserTyping()) {
      return;
    }

    const video = adapter.findActiveVideo();
    bindVideoListeners(video);

    // Wait for scroll transition / old overlay cleanup after any recent advance
    const now = Date.now();
    if (now - state.lastAdvanceAt < 1500) {
      return;
    }

    // Check for Sponsored / Ad card first and skip immediately
    if (state.settings.skipAds && typeof adapter.isAdVideo === 'function' && adapter.isAdVideo(video)) {
      state.currentlyAd = true;
      const adKey = video ? getVideoId(video) : location.pathname;
      const sameAd = adKey === state.lastSkippedAdId;
      const canSkip = !sameAd || now - state.lastAdSkipAt > 2500;

      if (canSkip) {
        cancelPendingAdvance();
        detector.reset();
        state.lastSkippedAdId = adKey;
        state.lastAdSkipAt = now;
        state.adsSkipped += 1;
        state.lastAdvanceMethod = adapter.advanceNext(video);
        state.lastAdvanceAt = now;
      }
      return;
    }

    state.currentlyAd = false;
    if (!video) return;

    const snapshot = {
      videoId: getVideoId(video),
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused,
      ended: forceEnded || video.ended,
      now: Date.now()
    };

    const result = detector.evaluate(snapshot);
    if (result.shouldAdvance) {
      triggerAdvance(adapter, video);
    }
  }

  function connectHeartbeatPort() {
    if (!state.enabled || !chrome.runtime?.id) return;
    if (heartbeatReconnectTimer) {
      clearTimeout(heartbeatReconnectTimer);
      heartbeatReconnectTimer = null;
    }
    try {
      heartbeatPort = chrome.runtime.connect({ name: 'svas-heartbeat' });
      heartbeatPort.onMessage.addListener((msg) => {
        if (msg?.type === 'HEARTBEAT_TICK') {
          evaluateCurrentVideo(false);
        }
      });
      heartbeatPort.onDisconnect.addListener(() => {
        heartbeatPort = null;
        if (state.enabled && chrome.runtime?.id) {
          heartbeatReconnectTimer = setTimeout(connectHeartbeatPort, 1000);
        }
      });
    } catch (_) {
      heartbeatPort = null;
    }
  }

  function startTimers() {
    stopTimers();

    // 1. Standard local timer (smooth when tab is visible/unfocused)
    localTimer = setInterval(() => evaluateCurrentVideo(false), 250);

    // 2. Inline Web Worker timer (less throttled in background; falls back safely if CSP blocks blob:)
    try {
      const workerCode = 'setInterval(() => postMessage(1), 300);';
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      workerTimer = new Worker(blobUrl);
      workerTimer.onmessage = () => evaluateCurrentVideo(false);
      workerTimer.onerror = () => {
        if (workerTimer) {
          workerTimer.terminate();
          workerTimer = null;
        }
      };
      URL.revokeObjectURL(blobUrl);
    } catch (_) {
      workerTimer = null;
    }

    // 3. Background service worker port heartbeat (immune to page CSP & tab throttling, auto-reconnects)
    connectHeartbeatPort();
  }

  function stopTimers() {
    if (localTimer) {
      clearInterval(localTimer);
      localTimer = null;
    }
    if (workerTimer) {
      workerTimer.terminate();
      workerTimer = null;
    }
    if (heartbeatReconnectTimer) {
      clearTimeout(heartbeatReconnectTimer);
      heartbeatReconnectTimer = null;
    }
    if (heartbeatPort) {
      try {
        heartbeatPort.disconnect();
      } catch (_) {
        // Ignore
      }
      heartbeatPort = null;
    }
    cancelPendingAdvance();
    bindVideoListeners(null);
  }

  function applyState(enabled, settings) {
    state.enabled = Boolean(enabled);
    if (settings) {
      state.settings = { ...state.settings, ...settings };
    }
    syncKeepAliveFlag();

    if (state.enabled) {
      detector.reset();
      startTimers();
      evaluateCurrentVideo(false);
    } else {
      stopTimers();
      detector.reset();
    }
  }

  function getLiveStatus() {
    const adapter = getAdapterForUrl(location.href);
    const video = adapter ? adapter.findActiveVideo() : null;
    return {
      supported: Boolean(adapter),
      platformName: adapter ? adapter.name : null,
      enabled: state.enabled,
      typing: isUserTyping(),
      hasVideo: Boolean(video),
      isAd: state.currentlyAd,
      adsSkipped: state.adsSkipped,
      paused: video ? video.paused : null,
      currentTime: video && Number.isFinite(video.currentTime) ? video.currentTime : null,
      duration: video && Number.isFinite(video.duration) ? video.duration : null,
      lastAdvanceMethod: state.lastAdvanceMethod
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'APPLY_STATE') {
      applyState(message.enabled, message.settings);
      sendResponse({ ok: true });
      return;
    }
    if (message.type === 'GET_STATUS') {
      sendResponse(getLiveStatus());
      return;
    }
  });

  // Instant sync whenever global enabled state or settings change in storage
  if (chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const nextEnabled = changes.enabled ? Boolean(changes.enabled.newValue) : state.enabled;
      const nextSettings = changes.settings
        ? { ...state.settings, ...(changes.settings.newValue || {}) }
        : state.settings;
      applyState(nextEnabled, nextSettings);
    });
  }

  // Initialize from global background state (handles new tabs, reloads & SPA navigations)
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (resp) => {
    if (chrome.runtime.lastError || !resp) return;
    applyState(resp.enabled, resp.settings);
  });
})();
