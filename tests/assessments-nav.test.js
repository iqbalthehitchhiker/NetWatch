/** @vitest-environment jsdom */
/**
 * tests/assessments-nav.test.js
 * Tests Assessments navbar button and leaderboard navigation.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Assessments navigation', () => {
  let app, auth;

  beforeEach(async () => {
    // Reset modules to get a fresh import
    vi.resetModules();

    // Load real index.html and inject into DOM
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf-8');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.innerHTML = parsed.body.innerHTML;

    // Stub window.scrollTo and other window methods
    window.scrollTo = vi.fn();
    window.alert = vi.fn();
    
    // Mock fetch
    globalThis.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      })
    );

    // Fresh import of app.js and auth.js
    auth = await import('../src/auth.js');
    app = await import('../src/app.js');
    
    // Trigger DOMContentLoaded to initialize event handlers
    document.dispatchEvent(new Event('DOMContentLoaded'));
    
    // Wait for grids to populate
    await vi.waitFor(() => expect(document.querySelector('#lesson-grid .lesson-card')).toBeTruthy());
  });

  it('#gnav-assessments exists, is a button, not aria-disabled; #gnav-leaderboard-btn does not exist; #gnav-my-results-btn still exists', () => {
    const assessments = document.getElementById('gnav-assessments');
    expect(assessments).toBeTruthy();
    expect(assessments.tagName).toBe('BUTTON');
    expect(assessments.hasAttribute('aria-disabled')).toBe(false);
    expect(assessments.getAttribute('onclick')).toBe('openAssessments()');
    
    const leaderboardBtn = document.getElementById('gnav-leaderboard-btn');
    expect(leaderboardBtn).toBeFalsy();
    
    const myResultsBtn = document.getElementById('gnav-my-results-btn');
    expect(myResultsBtn).toBeTruthy();
  });

  it('Guest: openAssessments() shows #modal-login; #screen-leaderboard stays hidden', () => {
    // Clear any session
    auth.clearStudentSession();
    
    const modal = document.getElementById('modal-login');
    const leaderboard = document.getElementById('screen-leaderboard');
    
    expect(modal.classList.contains('hidden')).toBe(true);
    expect(leaderboard.classList.contains('hidden')).toBe(true);
    
    app.openAssessments();
    
    expect(modal.classList.contains('hidden')).toBe(false);
    expect(leaderboard.classList.contains('hidden')).toBe(true);
  });

  it('Student: openAssessments() shows #screen-leaderboard', () => {
    // Set student session
    auth.setStudentSession('test-token', 'Test Student', '1234567890', 'quiz', 'Test S.');
    
    const leaderboard = document.getElementById('screen-leaderboard');
    expect(leaderboard.classList.contains('hidden')).toBe(true);
    
    app.openAssessments();
    
    expect(leaderboard.classList.contains('hidden')).toBe(false);
  });

  it('Guest then backFromLogin(): login modal closes, #screen-select is NOT shown, #screen-landing is still visible', () => {
    // Clear any session
    auth.clearStudentSession();
    
    // Open assessments as guest
    app.openAssessments();
    expect(document.getElementById('modal-login').classList.contains('hidden')).toBe(false);
    
    const landing = document.getElementById('screen-landing');
    const select = document.getElementById('screen-select');
    
    // Landing should still be visible
    landing.classList.remove('hidden');
    select.classList.add('hidden');
    
    // Back from login
    app.backFromLogin();
    
    expect(document.getElementById('modal-login').classList.contains('hidden')).toBe(true);
    expect(select.classList.contains('hidden')).toBe(true);
    expect(landing.classList.contains('hidden')).toBe(false);
  });

  it('Instructor: openAssessments() shows neither leaderboard nor login modal', () => {
    // Set instructor session
    auth.setInstructorToken('test-instructor-token', 'Test Instructor');
    
    const leaderboard = document.getElementById('screen-leaderboard');
    const modal = document.getElementById('modal-login');
    
    expect(leaderboard.classList.contains('hidden')).toBe(true);
    expect(modal.classList.contains('hidden')).toBe(true);
    
    app.openAssessments();
    
    expect(leaderboard.classList.contains('hidden')).toBe(true);
    expect(modal.classList.contains('hidden')).toBe(true);
    // Note: instructor sees a notification, but we can't easily test that without
    // mocking showNotification
  });

  it('goToLanding() removes active from #gnav-assessments', () => {
    // Set student session and open assessments
    auth.setStudentSession('test-token', 'Test Student', '1234567890', 'quiz', 'Test S.');
    app.openAssessments();
    
    const assessments = document.getElementById('gnav-assessments');
    expect(assessments.classList.contains('active')).toBe(true);
    
    app.goToLanding();
    
    expect(assessments.classList.contains('active')).toBe(false);
  });
});
