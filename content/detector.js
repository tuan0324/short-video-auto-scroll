(() => {
  class CompletionDetector {
    constructor(options = {}) {
      this.minDurationSec = options.minDurationSec ?? 1.0;
      this.nearEndMaxSec = options.nearEndMaxSec ?? 0.35;
      this.nearEndRatio = options.nearEndRatio ?? 0.08;
      this.minCooldownMs = options.minCooldownMs ?? 3000;
      this.reset();
    }

    reset() {
      this.currentVideoId = null;
      this.lastTime = 0;
      this.maxSeenTime = 0;
      this.hasPlayed = false;
      this.triggeredForVideo = false;
      this.lastTriggerAt = 0;
    }

    /**
     * Evaluate current video playback snapshot.
     * @param {Object} snapshot
     * @param {string} snapshot.videoId - Unique identifier for the current video
     * @param {number} snapshot.currentTime - Playback time in seconds
     * @param {number} snapshot.duration - Total duration in seconds
     * @param {boolean} snapshot.paused - Whether video is paused
     * @param {boolean} snapshot.ended - Whether video.ended is true
     * @param {number} snapshot.now - Current timestamp in ms
     * @returns {{ shouldAdvance: boolean, reason: string | null }}
     */
    evaluate(snapshot) {
      const { videoId, currentTime, duration, paused, ended, now } = snapshot;

      if (
        !videoId ||
        typeof duration !== 'number' ||
        !Number.isFinite(duration) ||
        duration < this.minDurationSec ||
        typeof currentTime !== 'number' ||
        !Number.isFinite(currentTime)
      ) {
        return { shouldAdvance: false, reason: null };
      }

      // New video detected -> reset tracking
      if (videoId !== this.currentVideoId) {
        this.currentVideoId = videoId;
        this.lastTime = currentTime;
        this.maxSeenTime = currentTime;
        this.hasPlayed = !paused && currentTime > 0.05;
        this.triggeredForVideo = false;
        this.lastTriggerAt = 0;
        return { shouldAdvance: false, reason: null };
      }

      const cooldownMs = Math.max(this.minCooldownMs, Math.min(duration * 500, 10000));
      const inCooldown = this.triggeredForVideo && now - this.lastTriggerAt < cooldownMs;

      if (inCooldown) {
        this.lastTime = currentTime;
        return { shouldAdvance: false, reason: null };
      }

      // Allow re-triggering if cooldown expired (e.g. previous advance failed or user scrolled back)
      if (this.triggeredForVideo && now - this.lastTriggerAt >= cooldownMs) {
        this.triggeredForVideo = false;
      }

      // 1. Explicit ended event/state (check before paused, since ended videos are paused)
      if (ended && (this.hasPlayed || currentTime >= duration * 0.5)) {
        this._markTriggered(now, currentTime);
        return { shouldAdvance: true, reason: 'ended' };
      }

      // Do not trigger while user has paused playback
      if (paused) {
        this.lastTime = currentTime;
        return { shouldAdvance: false, reason: null };
      }

      if (currentTime > 0.05) {
        this.hasPlayed = true;
      }

      // 2. Near-end detection for looping short videos (Shorts/Reels/TikTok)
      const endThreshold = Math.min(this.nearEndMaxSec, duration * this.nearEndRatio);
      const remaining = duration - currentTime;
      if (
        this.hasPlayed &&
        this.maxSeenTime >= duration * 0.5 &&
        remaining <= endThreshold
      ) {
        this._markTriggered(now, currentTime);
        return { shouldAdvance: true, reason: 'near-end' };
      }

      // 3. Loop-wrap detection (in case a background/throttled tick missed the exact end)
      const wrapDropThreshold = Math.max(1.0, duration * 0.5);
      const nearStartThreshold = Math.min(1.5, duration * 0.25);
      if (
        this.hasPlayed &&
        this.lastTime >= duration * 0.75 &&
        currentTime <= nearStartThreshold &&
        this.lastTime - currentTime >= wrapDropThreshold
      ) {
        this._markTriggered(now, currentTime);
        return { shouldAdvance: true, reason: 'loop-wrap' };
      }

      this.lastTime = currentTime;
      if (currentTime > this.maxSeenTime) {
        this.maxSeenTime = currentTime;
      }

      return { shouldAdvance: false, reason: null };
    }

    _markTriggered(now, currentTime) {
      this.triggeredForVideo = true;
      this.lastTriggerAt = now;
      this.lastTime = currentTime;
    }
  }

  if (typeof window !== 'undefined') {
    window.SVASDetector = { CompletionDetector };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CompletionDetector };
  }
})();
