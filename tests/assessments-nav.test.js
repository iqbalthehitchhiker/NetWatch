/** @vitest-environment jsdom */
/**
 * tests/assessments-nav.test.js
 * Tests Assessments navbar button and leaderboard navigation.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('Assessments navigation', () => {
  let app, auth, api;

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
    api = await import('../src/api.js');
    app = await import('../src/app.js');
    
    // Mock api.fetchLeaderboard
    vi.spyOn(api, 'fetchLeaderboard').mockResolvedValue({ ok: true, rows: [] });
    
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

  it('clicking the Fastest segment calls api.fetchLeaderboard exactly once with sort speed and the currently selected lesson, and the segment gets aria-pressed="true"', async () => {
    auth.setStudentSession('test-token', 'Test Student', '1234567890', 'quiz', 'Test S.');
    app.openAssessments();
    
    await vi.waitFor(() => expect(document.querySelector('.lb-seg-btn')).toBeTruthy());
    
    // Clear previous calls from openAssessments
    api.fetchLeaderboard.mockClear();
    
    const fastestBtn = document.querySelector('.lb-seg-btn[data-sort="speed"]');
    expect(fastestBtn).toBeTruthy();
    expect(fastestBtn.textContent).toBe('Fastest time');
    
    // Get current lesson selection
    const lessonSel = document.getElementById('lb-lesson');
    const currentLesson = lessonSel.value;
    
    // Click fastest
    fastestBtn.click();
    
    await vi.waitFor(() => expect(api.fetchLeaderboard).toHaveBeenCalledTimes(1));
    expect(api.fetchLeaderboard).toHaveBeenCalledWith({ lesson: currentLesson, sort: 'speed' });
    expect(fastestBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('note text updates for all four lesson/sort combinations', async () => {
    auth.setStudentSession('test-token', 'Test Student', '1234567890', 'quiz', 'Test S.');
    app.openAssessments();
    
    await vi.waitFor(() => expect(document.querySelector('.lb-seg-btn')).toBeTruthy());
    
    const note = document.getElementById('lb-note');
    const lessonSel = document.getElementById('lb-lesson');
    const scoreBtn = document.querySelector('.lb-seg-btn[data-sort="score"]');
    const speedBtn = document.querySelector('.lb-seg-btn[data-sort="speed"]');
    
    // Clear previous calls from openAssessments
    api.fetchLeaderboard.mockClear();
    
    // overall + score (default state)
    lessonSel.value = 'overall';
    lessonSel.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(note.textContent).toContain('total score'));
    expect(note.textContent).toContain('Each lesson counts');
    
    // overall + speed
    speedBtn.click();
    await vi.waitFor(() => expect(note.textContent).toContain('The same top 10 by total score'));
    expect(note.textContent).toContain('lessons completed, then total time');
    
    // lesson + score
    api.fetchLeaderboard.mockClear();
    lessonSel.value = 'ddos_edge';
    lessonSel.dispatchEvent(new Event('change'));
    scoreBtn.click();
    await vi.waitFor(() => expect(note.textContent).toContain('best score for this lesson'));
    expect(note.textContent).toContain('Ties are broken by the faster time');
    expect(lessonSel.value).toBe('ddos_edge');
    expect(api.fetchLeaderboard).toHaveBeenLastCalledWith({ lesson: 'ddos_edge', sort: 'score' });
    
    // lesson + speed
    api.fetchLeaderboard.mockClear();
    speedBtn.click();
    await vi.waitFor(() => expect(note.textContent).toContain('The same top 10 by best score'));
    expect(note.textContent).toContain('not a list of the fastest students overall');
    expect(lessonSel.value).toBe('ddos_edge');
    expect(api.fetchLeaderboard).toHaveBeenLastCalledWith({ lesson: 'ddos_edge', sort: 'speed' });
  });

  it('closing and reopening the tab keeps the selection and the note', async () => {
    auth.setStudentSession('test-token', 'Test Student', '1234567890', 'quiz', 'Test S.');
    app.openAssessments();
    
    await vi.waitFor(() => expect(document.querySelector('.lb-seg-btn')).toBeTruthy());
    
    const speedBtn = document.querySelector('.lb-seg-btn[data-sort="speed"]');
    const note = document.getElementById('lb-note');
    
    // Change to speed
    speedBtn.click();
    await vi.waitFor(() => expect(speedBtn.getAttribute('aria-pressed')).toBe('true'));
    const noteTextBefore = note.textContent;
    
    // Close and reopen
    app.closeLeaderboard();
    app.openAssessments();
    
    await vi.waitFor(() => expect(document.querySelector('.lb-seg-btn')).toBeTruthy());
    
    const speedBtnAfter = document.querySelector('.lb-seg-btn[data-sort="speed"]');
    const noteAfter = document.getElementById('lb-note');
    
    expect(speedBtnAfter.getAttribute('aria-pressed')).toBe('true');
    expect(noteAfter.textContent).toBe(noteTextBefore);
  });
});
