/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { openModules, proceedToTeach, proceedToLessons } from '../src/app.js';

describe('modules screen navigation', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="screen-landing" class="hidden"></div>
      <div id="screen-select" class="hidden"></div>
      <div id="screen-manage-students" class="hidden"></div>
      <div id="screen-leaderboard" class="hidden"></div>
      <div id="screen-modules" class="hidden">
        <div id="modules-root"></div>
      </div>
      <div id="app"></div>
      <div id="lesson-grid" style="display: none;"></div>
      <div id="skill-grid" style="display: none;"></div>
      <nav id="gnav-landing-nav">
        <a id="gnav-learn" class="gnav-landing-link"></a>
      </nav>
    `;
  });

  it('proceedToTeach() after openModules() hides #screen-modules and clears Learn tab', () => {
    openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);
    expect(learnTab.getAttribute('aria-current')).toBe('page');
    
    proceedToTeach();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
  });

  it('proceedToLessons() after openModules() hides #screen-modules and clears Learn tab', () => {
    openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);
    
    proceedToLessons();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
  });
});
