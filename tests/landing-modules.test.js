/** @vitest-environment jsdom */
/**
 * tests/landing-modules.test.js
 * Tests Learning Modules section and note in landing page.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Landing page Learning Modules section', () => {
  beforeEach(() => {
    // Load real index.html and inject into DOM
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf-8');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.innerHTML = parsed.body.innerHTML;
  });

  it('#lp-learn exists and sits before #lp-modes in document order', () => {
    const lpLearn = document.getElementById('lp-learn');
    const lpModes = document.getElementById('lp-modes');
    
    expect(lpLearn).toBeTruthy();
    expect(lpModes).toBeTruthy();
    
    // Check document order
    const allSections = Array.from(document.querySelectorAll('section'));
    const learnIndex = allSections.indexOf(lpLearn);
    const modesIndex = allSections.indexOf(lpModes);
    
    expect(learnIndex).toBeGreaterThan(-1);
    expect(modesIndex).toBeGreaterThan(-1);
    expect(learnIndex).toBeLessThan(modesIndex);
  });

  it('#lp-learn contains a button that calls openModules()', () => {
    const lpLearn = document.getElementById('lp-learn');
    expect(lpLearn).toBeTruthy();
    
    const button = lpLearn.querySelector('button[onclick="openModules()"]');
    expect(button).toBeTruthy();
    expect(button.getAttribute('onclick')).toBe('openModules()');
  });

  it('#lp-evidence contains .lp-evidence-note with a button that calls openModules()', () => {
    const lpEvidence = document.getElementById('lp-evidence');
    expect(lpEvidence).toBeTruthy();
    
    const note = lpEvidence.querySelector('.lp-evidence-note');
    expect(note).toBeTruthy();
    
    const button = note.querySelector('button[onclick="openModules()"]');
    expect(button).toBeTruthy();
    expect(button.getAttribute('onclick')).toBe('openModules()');
  });

  it('The existing #lp-modes section is unchanged', () => {
    const lpModes = document.getElementById('lp-modes');
    expect(lpModes).toBeTruthy();
    expect(lpModes.classList.contains('lp-modes-section')).toBe(true);
    
    // Check it has the expected heading
    const heading = lpModes.querySelector('#modes-heading');
    expect(heading).toBeTruthy();
  });

  it('The existing #lp-evidence section is unchanged', () => {
    const lpEvidence = document.getElementById('lp-evidence');
    expect(lpEvidence).toBeTruthy();
    expect(lpEvidence.classList.contains('lp-evidence-section')).toBe(true);
    
    // Check it has the expected heading
    const heading = lpEvidence.querySelector('#evidence-heading');
    expect(heading).toBeTruthy();
    expect(heading.textContent).toContain('Five views');
  });

  it('#pane-overview (simulation tab) is unchanged and exists', () => {
    const paneOverview = document.getElementById('pane-overview');
    expect(paneOverview).toBeTruthy();
    
    // Should be in the #app section, not landing
    const app = document.getElementById('app');
    expect(app).toBeTruthy();
    expect(app.contains(paneOverview)).toBe(true);
  });
});
