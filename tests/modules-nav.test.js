/** @vitest-environment jsdom */
/**
 * tests/modules-nav.test.js
 * Tests modules screen navigation using real index.html DOM.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Modules screen navigation (real HTML)', () => {
  let app;

  beforeEach(async () => {
    // Reset modules to get a fresh import
    vi.resetModules();

    // Load real index.html and inject into DOM
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf-8');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.innerHTML = parsed.body.innerHTML;

    // Stub window.scrollTo
    window.scrollTo = vi.fn();
    
    // Mock fetch
    globalThis.fetch = vi.fn();

    // Fresh import of app.js
    app = await import('../src/app.js');
  });

  it('#gnav-learn is a button with onclick calling openModules, no aria-disabled/data-section/data-nav', () => {
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab).toBeTruthy();
    expect(learnTab.tagName).toBe('BUTTON');
    expect(learnTab.getAttribute('onclick')).toBe('openModules()');
    expect(learnTab.hasAttribute('aria-disabled')).toBe(false);
    expect(learnTab.hasAttribute('data-section')).toBe(false);
    expect(learnTab.hasAttribute('data-nav')).toBe(false);
  });

  it('#screen-modules exists, contains #modules-root, starts hidden', () => {
    const screen = document.getElementById('screen-modules');
    expect(screen).toBeTruthy();
    expect(screen.classList.contains('hidden')).toBe(true);
    
    const root = document.getElementById('modules-root');
    expect(root).toBeTruthy();
    expect(screen.contains(root)).toBe(true);
  });

  it('openModules() from landing screen shows #screen-modules and hides #screen-landing', () => {
    const landing = document.getElementById('screen-landing');
    landing.classList.remove('hidden');
    
    app.openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    expect(landing.classList.contains('hidden')).toBe(true);
  });

  it('openModules() from select screen hides #screen-select', () => {
    const landing = document.getElementById('screen-landing');
    const select = document.getElementById('screen-select');
    landing.classList.add('hidden');
    select.classList.remove('hidden');
    
    app.openModules();
    
    expect(select.classList.contains('hidden')).toBe(true);
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
  });

  it('while open: #gnav-learn has class active and aria-current="page", others do not', () => {
    app.openModules();
    
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);
    expect(learnTab.getAttribute('aria-current')).toBe('page');
    
    // Check other tabs in gnav-landing-nav
    const nav = document.getElementById('gnav-landing-nav');
    const allTabs = Array.from(nav.querySelectorAll('.gnav-landing-link'));
    const otherTabs = allTabs.filter(t => t.id !== 'gnav-learn');
    
    otherTabs.forEach(tab => {
      expect(tab.classList.contains('active')).toBe(false);
      expect(tab.getAttribute('aria-current')).toBeNull();
    });
  });

  it('goToLanding() hides #screen-modules and clears Learn tab active state and aria-current', () => {
    app.openModules();
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    
    app.goToLanding();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
  });

  it('openModules() does nothing while #app has class "active"', () => {
    const appEl = document.getElementById('app');
    appEl.classList.add('active');
    const landing = document.getElementById('screen-landing');
    landing.classList.remove('hidden');
    
    app.openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    expect(landing.classList.contains('hidden')).toBe(false);
  });

  it('after openModules(), #gnav-landing-nav is not hidden', () => {
    app.openModules();
    
    const nav = document.getElementById('gnav-landing-nav');
    expect(nav.classList.contains('hidden')).toBe(false);
  });

  it('after adding class "active" to #app and calling updateGlobalNav(), #gnav-landing-nav is hidden', () => {
    const appEl = document.getElementById('app');
    appEl.classList.add('active');
    
    app.updateGlobalNav();
    
    const nav = document.getElementById('gnav-landing-nav');
    expect(nav.classList.contains('hidden')).toBe(true);
  });

  it('fetch spy is never called by openModules()', () => {
    app.openModules();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('after openModules() #modules-root contains "How NetWatch Works" and "Not started" badge', () => {
    expect(() => app.openModules()).not.toThrow();
    
    const root = document.getElementById('modules-root');
    expect(root.textContent).toContain('How NetWatch Works');
    expect(root.textContent).toContain('Not started');
  });

  it('openModule with returnTo="skills" shows module with Back button, clicking returns to skills screen', () => {
    app.openModule('m0-how-netwatch-works', 'skills');
    
    const screen = document.getElementById('screen-modules');
    expect(screen.classList.contains('hidden')).toBe(false);
    
    // Should show module viewer with "How NetWatch Works"
    const h1 = screen.querySelector('h1');
    expect(h1.textContent).toContain('How NetWatch Works');
    
    // Should show "Back" button (not "Back to list")
    const backBtn = Array.from(screen.querySelectorAll('button')).find(b => b.textContent === 'Back' && !b.textContent.includes('to'));
    expect(backBtn).toBeTruthy();
    
    // Click Back
    backBtn?.click();
    
    // Should hide #screen-modules and show #screen-select with skill-grid visible
    expect(screen.classList.contains('hidden')).toBe(true);
    const select = document.getElementById('screen-select');
    expect(select.classList.contains('hidden')).toBe(false);
    
    const skillGrid = document.getElementById('skill-grid');
    const lessonGrid = document.getElementById('lesson-grid');
    expect(skillGrid.style.display).not.toBe('none');
    expect(lessonGrid.style.display).toBe('none');
    
    // Learn tab should not be active
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(false);
  });

  it('openModule with returnTo="lessons" shows module with Back button, clicking returns to lessons screen', () => {
    app.openModule('m0-how-netwatch-works', 'lessons');
    
    const screen = document.getElementById('screen-modules');
    expect(screen.classList.contains('hidden')).toBe(false);
    
    // Should show "Back" button
    const backBtn = Array.from(screen.querySelectorAll('button')).find(b => b.textContent === 'Back' && !b.textContent.includes('to'));
    expect(backBtn).toBeTruthy();
    
    // Click Back
    backBtn?.click();
    
    // Should show lesson-grid visible, skill-grid hidden
    const select = document.getElementById('screen-select');
    expect(select.classList.contains('hidden')).toBe(false);
    
    const skillGrid = document.getElementById('skill-grid');
    const lessonGrid = document.getElementById('lesson-grid');
    expect(lessonGrid.style.display).not.toBe('none');
    expect(skillGrid.style.display).toBe('none');
  });

  it('openModule does nothing while #app has class "active"', () => {
    const appEl = document.getElementById('app');
    appEl.classList.add('active');
    
    app.openModule('m0-how-netwatch-works', 'skills');
    
    // #screen-modules should still be hidden
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
  });

  it('after openModule deep link, clicking Learn tab opens list with Back to list', () => {
    app.openModule('m0-how-netwatch-works', 'skills');
    
    // Click Learn tab (call openModules programmatically)
    app.openModules();
    
    // Should show modules list
    const root = document.getElementById('modules-root');
    expect(root.textContent).toContain('How NetWatch Works');
    const moduleCard = root.querySelector('.module-card');
    expect(moduleCard).toBeTruthy();
    
    // Now opening a module from the list should show "Back to list"
    const openBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Open');
    expect(openBtn).toBeTruthy();
    openBtn.click();
    
    const backToListBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Back to list');
    expect(backToListBtn).toBeTruthy();
  });

  it('proceedToTeach() after openModules() hides #screen-modules and clears Learn tab', () => {
    app.openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);
    expect(learnTab.getAttribute('aria-current')).toBe('page');
    
    app.proceedToTeach();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
  });

  it('proceedToLessons() after openModules() hides #screen-modules and clears Learn tab', () => {
    app.openModules();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(false);
    const learnTab = document.getElementById('gnav-learn');
    expect(learnTab.classList.contains('active')).toBe(true);
    
    app.proceedToLessons();
    
    expect(document.getElementById('screen-modules').classList.contains('hidden')).toBe(true);
    expect(learnTab.classList.contains('active')).toBe(false);
    expect(learnTab.getAttribute('aria-current')).toBeNull();
  });
});
