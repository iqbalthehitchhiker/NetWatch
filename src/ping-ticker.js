/**
 * ping-ticker.js
 * 
 * Displays a cmd-style ping terminal animation in the landing hero topology pane.
 * Shows rolling ping responses with timing variations and occasional timeouts.
 * 
 * Guards: safe in test environments, pauses when page is hidden.
 */

(function() {
  // Guard: not in a browser environment
  if (typeof document === 'undefined') {
    return;
  }

  // Guard: required elements missing
  const container = document.querySelector('.lp-ping');
  if (!container) {
    return;
  }

  const head = container.querySelector('.lp-ping-head');
  const body = container.querySelector('.lp-ping-body');
  if (!head || !body) {
    return;
  }

  // Configuration
  const TARGET = '10.0.2.1';
  const TIMINGS = [118, 126, 131, 139, 142, 148, 153, 141, 136, 144, 162, 147];
  const INTERVAL_MS = 1100;
  const START_DELAY_MS = 1600;
  const MAX_LINES = 3;
  const WARN_THRESHOLD = 140;

  // State
  let counter = 0;
  let intervalId = null;
  let isPaused = false;

  // Set header text
  head.textContent = 'C:\\> ping ' + TARGET;

  /**
   * Add a single ping line to the body
   */
  function addLine(text, className) {
    const line = document.createElement('div');
    line.textContent = text;
    if (className) {
      line.className = className;
    }
    body.appendChild(line);

    // Keep only the last MAX_LINES
    while (body.children.length > MAX_LINES) {
      body.removeChild(body.firstChild);
    }
  }

  /**
   * Generate next ping response
   */
  function tick() {
    counter++;

    // Every 8th entry is a timeout
    if (counter % 8 === 0) {
      addLine('Request timed out.', 'lp-ping-crit');
      return;
    }

    // Get timing from ring buffer
    const timing = TIMINGS[(counter - 1) % TIMINGS.length];
    const text = 'Reply from ' + TARGET + ': bytes=32 time=' + timing + 'ms TTL=62';
    const className = timing >= WARN_THRESHOLD ? 'lp-ping-warn' : '';
    addLine(text, className);
  }

  /**
   * Start the ticker
   */
  function start() {
    if (intervalId !== null) {
      return;
    }
    intervalId = setInterval(tick, INTERVAL_MS);
  }

  /**
   * Stop the ticker
   */
  function stop() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  /**
   * Check visibility and pause/resume accordingly
   */
  function checkVisibility() {
    const root = document.getElementById('screen-landing');
    const hidden = document.hidden || (root && root.classList.contains('hidden'));

    if (hidden && !isPaused) {
      isPaused = true;
      stop();
    } else if (!hidden && isPaused) {
      isPaused = false;
      start();
    }
  }

  // Guard: check for reduced motion preference
  const reducedMotion = typeof window !== 'undefined' 
    && typeof window.matchMedia === 'function' 
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion) {
    // Static display: show 3 lines including one timeout
    addLine('Reply from ' + TARGET + ': bytes=32 time=126ms TTL=62', '');
    addLine('Reply from ' + TARGET + ': bytes=32 time=142ms TTL=62', 'lp-ping-warn');
    addLine('Request timed out.', 'lp-ping-crit');
  } else {
    // Set up visibility listeners
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', checkVisibility);
    }

    const root = document.getElementById('screen-landing');
    if (root && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(checkVisibility);
      observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    }

    // Start after intro animation
    setTimeout(function() {
      checkVisibility();
      if (!isPaused) {
        start();
      }
    }, START_DELAY_MS);
  }
})();
