const toggleEnabled = document.getElementById('toggleEnabled');
const brandIcon = document.getElementById('brandIcon');
const platformPill = document.getElementById('platformPill');
const statusDot = document.getElementById('statusDot');
const platformText = document.getElementById('platformText');
const adsSkippedText = document.getElementById('adsSkippedText');
const playbackText = document.getElementById('playbackText');
const timeText = document.getElementById('timeText');
const progressFill = document.getElementById('progressFill');

const skipAds = document.getElementById('skipAds');
const keepAliveHidden = document.getElementById('keepAliveHidden');
const pauseWhenTyping = document.getElementById('pauseWhenTyping');
const delayRange = document.getElementById('delayRange');
const delayValue = document.getElementById('delayValue');

let activeTabId = null;
let statusTimer = null;

function formatTime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function updateDelayLabel(ms) {
  delayValue.textContent = `${(ms / 1000).toFixed(1)}s`;
}

function updateActiveVisual(enabled) {
  toggleEnabled.checked = Boolean(enabled);
  brandIcon.classList.toggle('active', Boolean(enabled));
}

function setProgress(currentTime, duration) {
  if (
    typeof currentTime === 'number' &&
    typeof duration === 'number' &&
    Number.isFinite(currentTime) &&
    Number.isFinite(duration) &&
    duration > 0
  ) {
    const pct = Math.max(0, Math.min(100, (currentTime / duration) * 100));
    progressFill.style.width = `${pct.toFixed(1)}%`;
    timeText.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
  } else {
    progressFill.style.width = '0%';
    timeText.textContent = '0:00 / 0:00';
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function refreshLiveStatus() {
  if (typeof activeTabId !== 'number') return;

  try {
    const status = await chrome.tabs.sendMessage(activeTabId, { type: 'GET_STATUS' });
    if (!status) {
      platformPill.className = 'pill pill-platform warn';
      statusDot.className = 'dot warn';
      platformText.textContent = 'Trang không hỗ trợ';
      playbackText.textContent = 'Mở Shorts / Reels / TikTok';
      playbackText.className = 'playback-state';
      setProgress(null, null);
      return;
    }

    adsSkippedText.textContent = `${status.adsSkipped || 0} ad`;

    if (!status.supported) {
      platformPill.className = 'pill pill-platform warn';
      statusDot.className = 'dot warn';
      platformText.textContent = 'Chưa vào Shorts/Reels';
      playbackText.textContent = 'Hãy mở 1 video ngắn';
      playbackText.className = 'playback-state';
      setProgress(null, null);
      return;
    }

    platformPill.className = 'pill pill-platform ok';
    platformText.textContent = status.platformName;

    if (!status.enabled) {
      statusDot.className = 'dot';
      playbackText.textContent = 'Đang tắt';
      playbackText.className = 'playback-state';
      setProgress(status.currentTime, status.duration);
      return;
    }

    if (status.isAd) {
      statusDot.className = 'dot warn';
      playbackText.textContent = 'Phát hiện quảng cáo • Đang skip...';
      playbackText.className = 'playback-state warn';
      setProgress(status.currentTime, status.duration);
      return;
    }

    if (status.typing) {
      statusDot.className = 'dot warn';
      playbackText.textContent = 'Tạm dừng (đang gõ chữ)';
      playbackText.className = 'playback-state warn';
      setProgress(status.currentTime, status.duration);
      return;
    }

    if (!status.hasVideo) {
      statusDot.className = 'dot live';
      playbackText.textContent = 'Đang tìm video...';
      playbackText.className = 'playback-state';
      setProgress(null, null);
      return;
    }

    setProgress(status.currentTime, status.duration);

    if (status.paused) {
      statusDot.className = 'dot warn';
      playbackText.textContent = 'Video đang tạm dừng';
      playbackText.className = 'playback-state warn';
    } else {
      statusDot.className = 'dot live';
      playbackText.textContent = 'Đang tự động theo dõi';
      playbackText.className = 'playback-state ok';
    }
  } catch (_) {
    platformPill.className = 'pill pill-platform warn';
    statusDot.className = 'dot warn';
    platformText.textContent = 'Trang không hỗ trợ';
    playbackText.textContent = 'Mở YouTube / FB / TikTok / IG';
    playbackText.className = 'playback-state';
    setProgress(null, null);
  }
}

async function saveSettings() {
  const settings = {
    delayMs: Number(delayRange.value),
    keepAliveHidden: keepAliveHidden.checked,
    pauseWhenTyping: pauseWhenTyping.checked,
    skipAds: skipAds.checked
  };
  await chrome.runtime.sendMessage({
    type: 'UPDATE_SETTINGS',
    tabId: activeTabId,
    settings
  });
}

async function init() {
  const tab = await getActiveTab();
  if (!tab || typeof tab.id !== 'number') return;
  activeTabId = tab.id;

  const state = await chrome.runtime.sendMessage({
    type: 'GET_STATE'
  });

  if (state) {
    updateActiveVisual(state.enabled);
    if (state.settings) {
      delayRange.value = String(state.settings.delayMs ?? 300);
      updateDelayLabel(Number(delayRange.value));
      keepAliveHidden.checked = Boolean(state.settings.keepAliveHidden);
      pauseWhenTyping.checked = Boolean(state.settings.pauseWhenTyping);
      skipAds.checked = state.settings.skipAds !== false;
    }
  }

  await chrome.runtime.sendMessage({
    type: 'ENSURE_TAB_READY',
    tabId: activeTabId
  });
  await refreshLiveStatus();
  statusTimer = setInterval(refreshLiveStatus, 500);
}

toggleEnabled.addEventListener('change', async () => {
  const enabled = toggleEnabled.checked;
  updateActiveVisual(enabled);
  await chrome.runtime.sendMessage({
    type: 'SET_GLOBAL_ENABLED',
    tabId: activeTabId,
    enabled
  });
  await refreshLiveStatus();
});

delayRange.addEventListener('input', () => {
  updateDelayLabel(Number(delayRange.value));
});

delayRange.addEventListener('change', saveSettings);
skipAds.addEventListener('change', saveSettings);
keepAliveHidden.addEventListener('change', saveSettings);
pauseWhenTyping.addEventListener('change', saveSettings);

window.addEventListener('unload', () => {
  if (statusTimer) clearInterval(statusTimer);
});

init();
