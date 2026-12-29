/**
 * Lightweight, frame-rate independent smooth wheel scrolling for window and scrollable containers.
 * Respects prefers-reduced-motion, browser zoom (Ctrl+wheel), and native scrollbar dragging.
 */
export function initSmoothScroll() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const states = new WeakMap();
  const activeTargets = new Set();
  let rafId = null;
  let lastTime = 0;

  const isWindow = (el) => el === window || el === document.documentElement || el === document.body;

  const getScrollTop = (target) =>
    isWindow(target) ? window.scrollY || window.pageYOffset : target.scrollTop;

  const getMaxScroll = (target) =>
    isWindow(target)
      ? Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      : Math.max(0, target.scrollHeight - target.clientHeight);

  const setScrollTop = (target, value) => {
    if (isWindow(target)) {
      window.scrollTo({ top: value, behavior: 'instant' });
    } else if (typeof target.scrollTo === 'function') {
      target.scrollTo({ top: value, behavior: 'instant' });
    } else {
      target.scrollTop = value;
    }
  };

  const findScrollableTarget = (startEl, deltaY) => {
    let el = startEl;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.nodeType === 1) {
        const tag = el.tagName;
        if (tag === 'SELECT') return null;
        if (el.classList && (el.classList.contains('chatbot-messages') || el.classList.contains('general-ats-modal-body'))) {
          return null;
        }
        if (tag === 'TEXTAREA') {
          const taMax = el.scrollHeight - el.clientHeight;
          if (taMax > 1 && ((deltaY > 0 && el.scrollTop < taMax - 0.5) || (deltaY < 0 && el.scrollTop > 0.5))) {
            return null;
          }
          el = el.parentElement;
          continue;
        }

        const style = window.getComputedStyle(el);
        const overflowY = style.overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
          const max = el.scrollHeight - el.clientHeight;
          if (max > 1) {
            const top = el.scrollTop;
            if ((deltaY > 0 && top < max - 0.5) || (deltaY < 0 && top > 0.5)) {
              return el;
            }
          }
          if (style.overscrollBehaviorY === 'contain' || style.overscrollBehaviorY === 'none') {
            return null;
          }
        }
      }
      el = el.parentElement;
    }

    if (document.body.style.overflow === 'hidden') return null;

    const winMax = document.documentElement.scrollHeight - window.innerHeight;
    if (winMax > 1) {
      const winTop = window.scrollY || window.pageYOffset;
      if ((deltaY > 0 && winTop < winMax - 0.5) || (deltaY < 0 && winTop > 0.5)) {
        return window;
      }
    }
    return null;
  };

  const normalizeDeltaY = (e) => {
    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 32; // DOM_DELTA_LINE
    else if (e.deltaMode === 2) delta *= window.innerHeight * 0.85; // DOM_DELTA_PAGE
    return delta;
  };

  const tick = (now) => {
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
    lastTime = now;

    // Frame-rate independent exponential smoothing (silky momentum glide)
    const factor = 1 - Math.exp(-8 * dt);

    for (const target of activeTargets) {
      const state = states.get(target);
      if (!state) {
        activeTargets.delete(target);
        continue;
      }

      const actual = getScrollTop(target);
      // If user dragged scrollbar or jumped programmatically, resync
      if (Math.abs(actual - state.lastWritten) > 4) {
        state.current = actual;
        state.target = actual;
        activeTargets.delete(target);
        continue;
      }

      const max = getMaxScroll(target);
      state.target = Math.max(0, Math.min(max, state.target));
      state.current += (state.target - state.current) * factor;

      if (Math.abs(state.target - state.current) < 0.35) {
        state.current = state.target;
        setScrollTop(target, state.current);
        state.lastWritten = getScrollTop(target);
        activeTargets.delete(target);
      } else {
        setScrollTop(target, state.current);
        state.lastWritten = getScrollTop(target);
      }
    }

    if (activeTargets.size > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
      lastTime = 0;
    }
  };

  const onWheel = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    const deltaY = normalizeDeltaY(e);
    if (!deltaY) return;

    const target = findScrollableTarget(e.target, deltaY);
    if (!target) return;

    e.preventDefault();

    let state = states.get(target);
    const actual = getScrollTop(target);
    if (!state || !activeTargets.has(target)) {
      state = {
        current: actual,
        target: actual,
        lastWritten: actual,
      };
      states.set(target, state);
    } else if (Math.abs(actual - state.lastWritten) > 4) {
      state.current = actual;
      state.target = actual;
    }

    const max = getMaxScroll(target);
    state.target = Math.max(0, Math.min(max, state.target + deltaY));

    activeTargets.add(target);
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
}
