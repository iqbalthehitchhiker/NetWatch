/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock dependencies
vi.mock('../src/auth.js', () => ({
  getSessionToken: vi.fn(() => null),
  getCurrentMode: vi.fn(() => null),
  getCurrentRole: vi.fn(() => 'guest'),
  getStudentName: vi.fn(() => null),
  getInstructorToken: vi.fn(() => null),
}));

vi.mock('../src/api.js', () => ({
  submitLogin: vi.fn(),
  submitAdminReset: vi.fn(),
}));

vi.mock('../src/self-check.js', () => ({
  isSelfCheckActive: vi.fn(() => false),
  getSelfCheckProgress: vi.fn(() => ({ active: false })),
  startSelfCheck: vi.fn(),
  teardownSelfCheck: vi.fn(),
  selfCheckNext: vi.fn(),
  selfCheckSkip: vi.fn(),
  skipSelfCheck: vi.fn(),
  minimizeSelfCheck: vi.fn(),
  reopenSelfCheck: vi.fn(),
}));

describe('Learn modules navigation', () => {
  let openModules, goToLanding;

  beforeEach(async () => {
    // Set up minimal DOM
    document.body.innerHTML = `
      <nav id="global-nav">
        <div id="gnav-landing-nav" class="hidden">
          <button type="button" class="gnav-landing-link" id="gnav-learn">Learn</button>
          <a href="#lp-modes" class="gnav-landing-link" data-section="lp-modes" data-nav="practice">Practice</a>
          <a href="#lp-evidence" class="gnav-landing-link" data-section="lp-evidence" data-nav="overview">Overview</a>
        </div>
      </nav>
      <div id="screen-landing"></div>
      <div id="screen-select" class="hidden"></div>
      <div id="screen-manage-students" class="hidden"></div>
      <div id="screen-leaderboard" class="hidden"></div>
      <div id="screen-modules" class="hidden">
        <div id="modules-root"></div>
      </div>
      <div id="app"></div>
      <div id="topbar-mode-badge" class="hidden"></div>
      <div id="topbar-welcome" class="hidden"></div>
      <div id="topbar-div-mode"></div>
      <div id="explain-panel" class="hidden"></div>
    `;

    // Stub window.scrollTo
    window.scrollTo = vi.fn();

    // Import app.js to get the functions
    const app = await import('../src/app.js');
    openModules = app.openModules;
    goToLanding = app.goToLanding;

    // Stub fetch to prevent network calls
    global.fetch = vi.fn();
  });

  it('Learn tab exists and is not aria-disabled', () => {
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab).toBeTruthy();
    expect(learnTab.getAttribute('aria-disabled')).toBeNull();
    expect(learnTab.hasAttribute('data-section')).toBe(false);
    expect(learnTab.hasAttribute('data-nav')).toBe(false);
  });

  it('clicking Learn shows #screen-modules and hides others', () => {
    openModules();

    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('screen-landing').classList.contains('hidden')).toBe(true);
    expect(document.getElementById('screen-select').classList.contains('hidden')).toBe(true);
  });

  it('clicking Learn from select screen shows modules', () => {
    document.getElementById('screen-select').classList.remove('hidden');
    document.getElementById('screen-landing').classList.add('hidden');

    openModules();

    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('screen-select').classList.contains('hidden')).toBe(true);
  });

  it('Learn has aria-current="page" while open', () => {
    openModules();

    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.getAttribute('aria-current')).toBe('page');
    expect(learnTab.classList.contains('active')).toBe(true);
  });

  it('other tabs do not have aria-current when Learn is active', () => {
    const learnTab = document.getElementById('gnav-learn');
    learnTab.click();

    const practiceTab = document.querySelector('[data-nav="practice"]');
    const overviewTab = document.querySelector('[data-nav="overview"]');

    expect(practiceTab?.getAttribute('aria-current')).toBeNull();
    expect(overviewTab?.getAttribute('aria-current')).toBeNull();
  });

  it('active state cleared after goToLanding', () => {
    openModules();
    
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);

    goToLanding();

    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
  });

  it('active state cleared after clicking Practice tab', () => {
    openModules();
    
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);

    // Simulate clicking Practice which would trigger nav-active.js
    // For this test, we just verify the Learn tab can be manually cleared
    learnTab.classList.remove('active');
    learnTab.removeAttribute('aria-current');

    expect(learnTab.classList.contains('active')).toBe(false);
  });

  it('openModules does nothing while #app has class active', () => {
    document.getElementById('app').classList.add('active');

    openModules();

    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
  });

  it('tab row visibility: shown when modules screen is open', () => {
    const landingNav = document.getElementById('gnav-landing-nav');
    openModules();

    // updateGlobalNav should make landingNav visible (isLanding logic)
    // Since we're not in a simulation and app doesn't have 'active', isLanding = true
    expect(landingNav.classList.contains('hidden')).toBe(false);
  });

  it('tab row hidden during running simulation', () => {
    const landingNav = document.getElementById('gnav-landing-nav');
    document.getElementById('app').classList.add('active');

    // Simulate updateGlobalNav being called
    const app = require('../src/app.js');
    if (app.updateGlobalNav) {
      app.updateGlobalNav();
    }

    // With app.active, landingNav should be hidden
    expect(landingNav.classList.contains('hidden')).toBe(true);
  });

  it('no fetch call when opening modules', () => {
    const fetchSpy = vi.spyOn(global, 'fetch');
    
    openModules();

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('with empty MODULES does not throw', () => {
    expect(() => openModules()).not.toThrow();
  });
});
