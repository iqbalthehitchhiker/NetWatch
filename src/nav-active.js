/**
 * nav-active.js
 * 
 * Tracks which landing page section is in view and sets the active tab
 * in the global navbar. Only runs on the landing screen.
 * 
 * Also handles click routing for navbar tabs and Get started button from
 * any non-simulation screen.
 * 
 * Guards: returns silently if IntersectionObserver is unavailable or
 * elements are missing (safe in test environments).
 */

(function() {
  // Guard: IntersectionObserver not available (old browsers, test stubs)
  if (typeof IntersectionObserver === 'undefined') {
    return;
  }

  // Guard: required elements missing
  const nav = document.getElementById('gnav-landing-nav');
  if (!nav) return;

  const modesSection = document.getElementById('lp-modes');
  const evidenceSection = document.getElementById('lp-evidence');
  
  if (!modesSection || !evidenceSection) return;

  // Get all tabs with data-section attributes
  const tabs = Array.from(nav.querySelectorAll('[data-section]'));
  if (tabs.length === 0) return;

  let currentSection = null;

  /**
   * Update active tab based on current section
   */
  function updateActiveTab(sectionId) {
    if (currentSection === sectionId) return; // No change
    currentSection = sectionId;

    tabs.forEach(tab => {
      const isActive = tab.getAttribute('data-section') === sectionId;
      
      if (isActive) {
        tab.classList.add('active');
        tab.setAttribute('aria-current', 'location');
      } else {
        tab.classList.remove('active');
        tab.removeAttribute('aria-current');
      }
    });
  }

  /**
   * Clear all active states (above first section)
   */
  function clearActiveTab() {
    if (currentSection === null) return; // Already clear
    currentSection = null;

    tabs.forEach(tab => {
      tab.classList.remove('active');
      tab.removeAttribute('aria-current');
    });
  }

  // IntersectionObserver: watch sections crossing 35% down viewport
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        const sectionId = entry.target.id;
        
        // Section entering viewport at 35% threshold
        if (entry.isIntersecting) {
          updateActiveTab(sectionId);
        } 
        // If lp-modes is leaving upward, clear active state (hero visible)
        else if (sectionId === 'lp-modes' && entry.boundingClientRect.top > 0) {
          clearActiveTab();
        }
      });
    },
    {
      root: null,
      rootMargin: '-35% 0px -65% 0px', // Trigger at 35% down viewport
      threshold: 0
    }
  );

  // Observe both sections
  observer.observe(modesSection);
  observer.observe(evidenceSection);

  // Cleanup when landing is hidden (navigation away)
  // Use MutationObserver to watch for class changes on #screen-landing
  const landingScreen = document.getElementById('screen-landing');
  if (landingScreen) {
    const landingObserver = new MutationObserver((mutations) => {
      mutations.forEach(mutation => {
        if (mutation.attributeName === 'class') {
          if (landingScreen.classList.contains('hidden')) {
            clearActiveTab();
          }
        }
      });
    });

    landingObserver.observe(landingScreen, { attributes: true });
  }

  // ─── Click routing for navbar tabs and Get started ─────────────────────────
  
  const globalNav = document.getElementById('global-nav');
  if (!globalNav) return;

  /**
   * Check if an element is visible (not .hidden)
   */
  function isVisible(el) {
    return el && !el.classList.contains('hidden');
  }

  /**
   * Scroll to a target element with appropriate behavior
   */
  function scrollToTarget(targetId) {
    const target = document.getElementById(targetId);
    if (!target) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start'
    });
  }

  /**
   * Handle delegated clicks on [data-nav] elements
   */
  globalNav.addEventListener('click', (e) => {
    const target = e.target.closest('[data-nav]');
    if (!target) return;

    // Only handle plain left clicks
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      return;
    }

    const action = target.getAttribute('data-nav');
    if (!action) return;

    e.preventDefault();

    // Guard: check if window functions exist
    const goToLanding = window.goToLanding;
    const proceedToTeach = window.proceedToTeach;
    
    if (typeof goToLanding !== 'function' || typeof proceedToTeach !== 'function') {
      return; // Fail silently in test environments
    }

    // Guard: check if app element exists
    const appEl = document.getElementById('app');
    if (!appEl) return;

    // Never act if simulation is active
    if (appEl.classList.contains('active')) return;

    const screenLanding = document.getElementById('screen-landing');
    const screenSelect = document.getElementById('screen-select');

    // ── Handle "practice" and "quiz" actions ──────────────────────────────────
    if (action === 'practice' || action === 'quiz') {
      const go = action === 'quiz' ? window.proceedToLessons : proceedToTeach;
      if (typeof go !== 'function') return;

      const onLanding = isVisible(screenLanding);
      const onSelect = isVisible(screenSelect);

      if (onLanding || onSelect) {
        // Already on landing or select screen, go directly
        go();
      } else {
        // On leaderboard, manage-students, etc. — go to landing first
        goToLanding();
        // Wait for goToLanding to complete (it calls scrollTo(0,0) at the end)
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            go();
          });
        });
      }
      return;
    }

    // ── Handle "overview" and "start" actions (scroll targets) ────────────────
    const targetId = action === 'overview' ? 'lp-evidence' : 'lp-modes';
    const sectionEl = document.getElementById(targetId);
    if (!sectionEl) return; // Fail silently if target missing

    if (isVisible(screenLanding)) {
      // On landing screen, just scroll
      scrollToTarget(targetId);
    } else {
      // On another screen, go to landing first then scroll
      goToLanding();
      // Wait two animation frames for goToLanding's scrollTo(0,0) to settle
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollToTarget(targetId);
        });
      });
    }
  });
})();
