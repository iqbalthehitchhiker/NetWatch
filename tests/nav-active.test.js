/** @vitest-environment jsdom */
/**
 * tests/nav-active.test.js
 * Tests nav-active.js click routing for Practice and Quiz tabs.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

describe('nav-active.js click routing', () => {
  let goToLanding, proceedToTeach, proceedToLessons;
  let globalNav, landingNav, screenLanding, screenSelect, app, lpModes, lpEvidence;

  beforeEach(() => {
    // Reset modules
    vi.resetModules();

    // Stub observers and requestAnimationFrame
    global.IntersectionObserver = vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
    }));

    global.MutationObserver = vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
    }));

    global.requestAnimationFrame = vi.fn((cb) => {
      cb();
      return 1;
    });

    global.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    // Create mock window functions
    goToLanding = vi.fn();
    proceedToTeach = vi.fn();
    proceedToLessons = vi.fn();

    window.goToLanding = goToLanding;
    window.proceedToTeach = proceedToTeach;
    window.proceedToLessons = proceedToLessons;

    // Build minimal DOM
    document.body.innerHTML = `
      <nav id="global-nav">
        <nav id="gnav-landing-nav">
          <button type="button" class="gnav-landing-link" id="gnav-learn" onclick="openModules()">Learn</button>
          <a href="#lp-modes" class="gnav-landing-link" data-section="lp-modes" data-nav="practice">Practice</a>
          <a href="#lp-modes" class="gnav-landing-link" data-nav="quiz">Quiz</a>
          <button type="button" class="gnav-landing-link" id="gnav-assessments" onclick="openAssessments()">Assessments</button>
          <a href="#lp-evidence" class="gnav-landing-link" data-section="lp-evidence" data-nav="overview">Overview</a>
        </nav>
      </nav>
      <div id="lp-modes"></div>
      <div id="lp-evidence"></div>
      <div id="screen-landing"></div>
      <div id="screen-select" class="hidden"></div>
      <div id="app"></div>
    `;

    // Store references
    globalNav = document.getElementById('global-nav');
    landingNav = document.getElementById('gnav-landing-nav');
    screenLanding = document.getElementById('screen-landing');
    screenSelect = document.getElementById('screen-select');
    app = document.getElementById('app');
    lpModes = document.getElementById('lp-modes');
    lpEvidence = document.getElementById('lp-evidence');
  });

  afterEach(() => {
    delete window.goToLanding;
    delete window.proceedToTeach;
    delete window.proceedToLessons;
    delete global.IntersectionObserver;
    delete global.MutationObserver;
    delete global.requestAnimationFrame;
    delete global.matchMedia;
  });

  it('Click on [data-nav="quiz"] while #screen-landing is visible: proceedToLessons called once, proceedToTeach not called', async () => {
    // Import nav-active.js to execute the IIFE
    await import('../src/nav-active.js');

    // Make landing visible
    screenLanding.classList.remove('hidden');
    screenSelect.classList.add('hidden');

    // Find and click Quiz link
    const quizLink = landingNav.querySelector('[data-nav="quiz"]');
    expect(quizLink).toBeTruthy();

    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    quizLink.dispatchEvent(clickEvent);

    expect(proceedToLessons).toHaveBeenCalledOnce();
    expect(proceedToTeach).not.toHaveBeenCalled();
  });

  it('Click on [data-nav="practice"]: proceedToTeach called, proceedToLessons not called (regression)', async () => {
    // Import nav-active.js to execute the IIFE
    await import('../src/nav-active.js');

    // Make landing visible
    screenLanding.classList.remove('hidden');
    screenSelect.classList.add('hidden');

    // Find and click Practice link
    const practiceLink = landingNav.querySelector('[data-nav="practice"]');
    expect(practiceLink).toBeTruthy();

    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    practiceLink.dispatchEvent(clickEvent);

    expect(proceedToTeach).toHaveBeenCalledOnce();
    expect(proceedToLessons).not.toHaveBeenCalled();
  });

  it('Click on Quiz while landing and select are both hidden: goToLanding called, then proceedToLessons', async () => {
    // Import nav-active.js to execute the IIFE
    await import('../src/nav-active.js');

    // Make both landing and select hidden (e.g., on leaderboard)
    screenLanding.classList.add('hidden');
    screenSelect.classList.add('hidden');

    // Find and click Quiz link
    const quizLink = landingNav.querySelector('[data-nav="quiz"]');
    expect(quizLink).toBeTruthy();

    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    quizLink.dispatchEvent(clickEvent);

    expect(goToLanding).toHaveBeenCalledOnce();
    expect(proceedToLessons).toHaveBeenCalledOnce();
    expect(proceedToTeach).not.toHaveBeenCalled();
  });

  it('Click on Quiz while #app has class "active": nothing is called', async () => {
    // Import nav-active.js to execute the IIFE
    await import('../src/nav-active.js');

    // Make app active (simulation running)
    app.classList.add('active');
    screenLanding.classList.remove('hidden');

    // Find and click Quiz link
    const quizLink = landingNav.querySelector('[data-nav="quiz"]');
    expect(quizLink).toBeTruthy();

    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });

    quizLink.dispatchEvent(clickEvent);

    expect(goToLanding).not.toHaveBeenCalled();
    expect(proceedToTeach).not.toHaveBeenCalled();
    expect(proceedToLessons).not.toHaveBeenCalled();
  });

  it('The Quiz link has no data-section attribute', () => {
    const quizLink = landingNav.querySelector('[data-nav="quiz"]');
    expect(quizLink).toBeTruthy();
    expect(quizLink.hasAttribute('data-section')).toBe(false);
  });
});
