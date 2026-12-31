(() => {
  if (window.__SVAS_VISIBILITY_GUARD__) return;
  window.__SVAS_VISIBILITY_GUARD__ = true;

  const isKeepAliveActive = () => {
    try {
      return document.documentElement?.dataset?.svasKeepAlive === '1';
    } catch (_) {
      return false;
    }
  };

  // Override document.hidden and document.visibilityState only when keep-alive is active
  const hiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  if (hiddenDesc && typeof hiddenDesc.get === 'function') {
    Object.defineProperty(Document.prototype, 'hidden', {
      configurable: true,
      get() {
        if (isKeepAliveActive()) return false;
        return hiddenDesc.get.call(this);
      }
    });
  }

  const visStateDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  if (visStateDesc && typeof visStateDesc.get === 'function') {
    Object.defineProperty(Document.prototype, 'visibilityState', {
      configurable: true,
      get() {
        if (isKeepAliveActive()) return 'visible';
        return visStateDesc.get.call(this);
      }
    });
  }

  const hasFocusOrig = Document.prototype.hasFocus;
  if (typeof hasFocusOrig === 'function') {
    Document.prototype.hasFocus = function () {
      if (isKeepAliveActive()) return true;
      return hasFocusOrig.call(this);
    };
  }

  // Block visibilitychange / blur events from reaching page scripts while keep-alive is active
  const blockEventIfActive = (event) => {
    if (isKeepAliveActive()) {
      event.stopImmediatePropagation();
    }
  };

  document.addEventListener('visibilitychange', blockEventIfActive, true);
  document.addEventListener('webkitvisibilitychange', blockEventIfActive, true);
  document.addEventListener('blur', blockEventIfActive, true);
  document.addEventListener('focusout', blockEventIfActive, true);
  document.addEventListener('freeze', blockEventIfActive, true);
  window.addEventListener('visibilitychange', blockEventIfActive, true);
  window.addEventListener('blur', blockEventIfActive, true);
  window.addEventListener('pagehide', blockEventIfActive, true);
})();
