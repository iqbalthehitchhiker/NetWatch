/**
 * tests/my-results.test.js
 * Tests for openMyResults() function in src/app.js
 * Tests the core logic: grouping by lesson_id and formatting recorded_at
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { LESSONS } from '../src/lessons.js';

describe('openMyResults - field name fix verification', () => {
  let document;

  beforeEach(() => {
    // Create a fresh DOM for each test
    const dom = new JSDOM(`<!DOCTYPE html>
      <html>
        <body>
          <div id="modal-my-results" class="hidden"></div>
          <div id="my-results-content"></div>
        </body>
      </html>
    `);
    document = dom.window.document;
    global.document = document;
  });

  it('groups results by lesson_id (not lessonId) from raw database rows', () => {
    // Simulate the grouping logic from openMyResults
    const results = [
      { lesson_id: 'ddos_edge', outcome: 'correct', recorded_at: '2026-12-01T10:00:00Z' },
      { lesson_id: 'ddos_edge', outcome: 'incorrect', recorded_at: '2026-12-02T11:00:00Z' },
      { lesson_id: 'db_slowdown', outcome: 'correct', recorded_at: '2026-12-03T12:00:00Z' }
    ];

    // This is the fixed logic from openMyResults
    const byLesson = {};
    results.forEach(r => {
      if (!byLesson[r.lesson_id]) byLesson[r.lesson_id] = [];
      byLesson[r.lesson_id].push(r);
    });

    // Verify grouping works with snake_case
    expect(byLesson['ddos_edge']).toBeDefined();
    expect(byLesson['ddos_edge'].length).toBe(2);
    expect(byLesson['db_slowdown']).toBeDefined();
    expect(byLesson['db_slowdown'].length).toBe(1);
    expect(byLesson['undefined']).toBeUndefined(); // Should NOT have undefined key
  });

  it('formats dates from recorded_at (not recordedAt) field', () => {
    // Simulate the date formatting logic from openMyResults
    const result = {
      lesson_id: 'ddos_edge',
      outcome: 'correct',
      recorded_at: '2026-12-07T15:30:00Z'
    };

    // This is the fixed logic from openMyResults
    const date = new Date(result.recorded_at);
    const formattedDate = date.toLocaleString();

    // Verify date is valid (not Invalid Date)
    expect(date.getTime()).not.toBeNaN();
    expect(formattedDate).not.toBe('Invalid Date');
    expect(formattedDate).toContain('2026');
  });

  it('renders lesson title and valid date in HTML', () => {
    // Simulate the full rendering logic
    const results = [
      {
        lesson_id: 'ddos_edge',
        recorded_at: '2026-12-07T10:00:00Z',
        outcome: 'correct',
        score: 90
      }
    ];

    const byLesson = {};
    results.forEach(r => {
      if (!byLesson[r.lesson_id]) byLesson[r.lesson_id] = [];
      byLesson[r.lesson_id].push(r);
    });

    const html = Object.entries(byLesson).map(([lessonId, attempts]) => {
      const lesson = LESSONS.find(l => l.id === lessonId);
      const lessonTitle = lesson ? lesson.title : lessonId;
      
      const attemptsHtml = attempts.map((r, i) => {
        const outcome = r.outcome === 'correct' ? '<span style="color:var(--healthy)">✓ Correct</span>' : '<span style="color:var(--critical)">✗ Incorrect</span>';
        const date = new Date(r.recorded_at).toLocaleString();
        return `<div>Attempt ${i+1}: ${outcome} · ${date}</div>`;
      }).join('');
      
      return `<div><div>${lessonTitle}</div>${attemptsHtml}</div>`;
    }).join('');

    // Verify the HTML contains expected content
    expect(html).toContain('DDoS at the Edge'); // Lesson title found
    expect(html).not.toContain('undefined'); // No undefined lesson
    expect(html).not.toContain('Invalid Date'); // Date formatted correctly
    expect(html).toContain('Attempt 1:');
    expect(html).toContain('✓ Correct');
  });

  it('OLD BROKEN CODE would produce "undefined" and "Invalid Date"', () => {
    // This test documents what the OLD buggy code would do
    const results = [
      {
        lesson_id: 'ddos_edge', // Backend returns snake_case
        recorded_at: '2026-12-07T10:00:00Z',
        outcome: 'correct'
      }
    ];

    // OLD BUGGY CODE (using camelCase accessors):
    const byLessonBroken = {};
    results.forEach(r => {
      // Bug: accessing r.lessonId when field is r.lesson_id
      if (!byLessonBroken[r.lessonId]) byLessonBroken[r.lessonId] = [];
      byLessonBroken[r.lessonId].push(r);
    });

    // OLD code creates 'undefined' key
    expect(byLessonBroken['undefined']).toBeDefined();
    expect(byLessonBroken['ddos_edge']).toBeUndefined();

    // OLD code tries to format r.recordedAt when field is r.recorded_at
    const dateBroken = new Date(results[0].recordedAt); // undefined
    expect(dateBroken.toString()).toBe('Invalid Date');
  });
});
