const DEFAULT_SETTINGS = {
  delayMs: 300,
  keepAliveHidden: true,
  pauseWhenTyping: true,
  skipAds: true
};

const SUPPORTED_URL_PATTERNS = [
  '*://*.youtube.com/*',
  '*://*.facebook.com/*',
  '*://*.tiktok.com/*',
  '*://*.instagram.com/*'
];

const SUPPORTED_HOST_RE = /^https?:\/\/([^/]*\.)?(youtube\.com|facebook\.com|tiktok\.com|instagram\.com)\//i;

const activePorts = new Map(); // tabId -> { port, timer }

async function getState() {
  const stored = await chrome.storage.local.get(['enabled', 'settings']);
  return {
    enabled: Boolean(stored.enabled),
    settings: { ...DEFAULT_SETTINGS, ...(stored.settings || {}) }
  };
}

async function updateGlobalBadge(enabled) {
  try {
    await chrome.action.setBadgeText({ text: enabled ? 'ON' : '' });
    if (enabled) {
      await chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
    }
  } catch (_) {
    // Ignore badge update errors
  }
}

function stopPortHeartbeat(tabId) {
  const entry = activePorts.get(tabId);
  if (entry) {
    if (entry.timer) clearInterval(entry.timer);
    activePorts.delete(tabId);
  }
}

function stopAllHeartbeats() {
  for (const tabId of Array.from(activePorts.keys())) {
    stopPortHeartbeat(tabId);
  }
}

async function injectScriptsIntoTab(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/visibility-guard.js'],
      world: 'MAIN'
    });
  } catch (_) {
    // Ignore MAIN world injection errors
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content/detector.js', 'content/adapters.js', 'content/controller.js']
  });
}

async function applyStateToTab(tabId, tabUrl, enabled, settings) {
  if (typeof tabId !== 'number') return;
  if (tabUrl && !SUPPORTED_HOST_RE.test(tabUrl)) return;

  try {
    await chrome.tabs.sendMessage(tabId, {
      type: 'APPLY_STATE',
      enabled,
      settings
    });
  } catch (_) {
    // Content script not present (e.g. tab was open before extension install/reload) -> inject now
    if (!tabUrl || SUPPORTED_HOST_RE.test(tabUrl)) {
      try {
        await injectScriptsIntoTab(tabId);
        await chrome.tabs.sendMessage(tabId, {
          type: 'APPLY_STATE',
          enabled,
          settings
        });
      } catch (_) {
        // Tab is restricted or unsupported
      }
    }
  }
}

async function broadcastStateToSupportedTabs(enabled, settings, priorityTabId = null) {
  const seen = new Set();

  if (typeof priorityTabId === 'number') {
    seen.add(priorityTabId);
    try {
      const tab = await chrome.tabs.get(priorityTabId);
      await applyStateToTab(tab.id, tab.url, enabled, settings);
    } catch (_) {
      // Ignore
    }
  }

  try {
    const tabs = await chrome.tabs.query({ url: SUPPORTED_URL_PATTERNS });
    for (const tab of tabs) {
      if (typeof tab.id !== 'number' || seen.has(tab.id)) continue;
      seen.add(tab.id);
      await applyStateToTab(tab.id, tab.url, enabled, settings);
    }
  } catch (_) {
    // Ignore query errors
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'svas-heartbeat') return;
  const tabId = port.sender?.tab?.id;
  if (typeof tabId !== 'number') return;

  stopPortHeartbeat(tabId);

  const timer = setInterval(() => {
    try {
      port.postMessage({ type: 'HEARTBEAT_TICK', now: Date.now() });
    } catch (_) {
      stopPortHeartbeat(tabId);
    }
  }, 500);

  activePorts.set(tabId, { port, timer });

  port.onDisconnect.addListener(() => {
    stopPortHeartbeat(tabId);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  stopPortHeartbeat(tabId);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === 'GET_STATE' || message.type === 'GET_TAB_STATE') {
      const state = await getState();
      await updateGlobalBadge(state.enabled);
      sendResponse(state);
      return;
    }

    if (message.type === 'ENSURE_TAB_READY') {
      const state = await getState();
      if (typeof message.tabId === 'number') {
        try {
          const tab = await chrome.tabs.get(message.tabId);
          await applyStateToTab(tab.id, tab.url, state.enabled, state.settings);
        } catch (_) {
          // Ignore
        }
      }
      sendResponse({ ok: true });
      return;
    }

    if (message.type === 'SET_GLOBAL_ENABLED' || message.type === 'SET_TAB_ENABLED') {
      const enabled = Boolean(message.enabled);
      await chrome.storage.local.set({ enabled });
      await updateGlobalBadge(enabled);

      if (!enabled) {
        stopAllHeartbeats();
      }

      const { settings } = await getState();
      await broadcastStateToSupportedTabs(enabled, settings, message.tabId ?? null);
      sendResponse({ ok: true, enabled });
      return;
    }

    if (message.type === 'UPDATE_SETTINGS') {
      const current = await getState();
      const nextSettings = { ...current.settings, ...(message.settings || {}) };
      await chrome.storage.local.set({ settings: nextSettings });
      await broadcastStateToSupportedTabs(current.enabled, nextSettings, message.tabId ?? null);
      sendResponse({ ok: true, settings: nextSettings });
      return;
    }

    sendResponse({ ok: false });
  })();

  return true;
});

async function syncBadgeOnInit() {
  const { enabled } = await getState();
  await updateGlobalBadge(enabled);
}

chrome.runtime.onStartup.addListener(syncBadgeOnInit);
chrome.runtime.onInstalled.addListener(syncBadgeOnInit);
syncBadgeOnInit();
