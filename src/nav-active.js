/**
 * nav-active.js
 * 
 * Tracks which landing page section is in view and sets the active tab
 * in the global navbar. Only runs on the landing screen.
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
})();
