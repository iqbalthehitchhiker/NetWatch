/**
 * tests/my-results.test.js
 * Tests for openMyResults() function in src/app.js
 * Calls the real function with mocked dependencies.
 */

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock api module before importing app.js
vi.mock('../src/api.js', () => ({
  fetchStudentResults: vi.fn(),
  login: vi.fn(),
  startAttempt: vi.fn(),
  recordResult: vi.fn(),
  getResults: vi.fn(),
  loginInstructor: vi.fn(),
  adminReset: vi.fn(),
  getAttemptCount: vi.fn(),
  bulkCreateStudents: vi.fn(),
  getAllStudents: vi.fn(),
  deleteStudents: vi.fn(),
  bulkResetAttempts: vi.fn(),
  updateDisplayName: vi.fn(),
  fetchLeaderboard: vi.fn(),
}));

// Mock auth module
vi.mock('../src/auth.js', () => ({
  getStudentNPM: vi.fn(() => '1234567890'),
  getSessionToken: vi.fn(() => 'mock-token'),
  getCurrentMode: vi.fn(() => null),
  getStudentName: vi.fn(() => 'Test Student'),
  getCurrentRole: vi.fn(() => 'student'),
  getStudentDisplayName: vi.fn(() => 'Test S.'),
  setStudentSession: vi.fn(),
  clearStudentSession: vi.fn(),
  setInstructorToken: vi.fn(),
  getInstructorToken: vi.fn(() => null),
  clearInstructorToken: vi.fn(),
}));

describe('openMyResults() — real function with snake_case database rows', () => {
  let openMyResults, mockApi, mockAuth;

  beforeEach(async () => {
    // Set up minimal DOM
    document.body.innerHTML = `
      <div id="modal-my-results" class="hidden"></div>
      <div id="my-results-content"></div>
    `;

    // Import mocked modules
    mockApi = await import('../src/api.js');
    mockAuth = await import('../src/auth.js');

    // Reset mocks
    vi.clearAllMocks();
    mockAuth.getStudentNPM.mockReturnValue('1234567890');

    // Import the real function
    const appModule = await import('../src/app.js');
    openMyResults = appModule.openMyResults;
  });

  it('a. renders lesson title from LESSONS, not "undefined"', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([
      {
        lesson_id: 'ddos_edge',
        recorded_at: '2026-12-07T10:15:00.123Z',
        outcome: 'correct',
        score: 90,
        hints_used: 1,
        wrong_answers: 0,
        duration_seconds: 120,
        attempt_id: 'attempt-1'
      }
    ]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    expect(content).toContain('DDoS at the Edge');
    expect(content).not.toContain('undefined');
  });

  it('b. does not contain "Invalid Date"', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([
      {
        lesson_id: 'ddos_edge',
        recorded_at: '2026-12-07T10:15:00.123Z',
        outcome: 'correct',
        score: 85,
        hints_used: 0,
        wrong_answers: 1,
        duration_seconds: 100,
        attempt_id: 'attempt-2'
      }
    ]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    expect(content).not.toContain('Invalid Date');
  });

  it('c. contains the formatted date string', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([
      {
        lesson_id: 'db_slowdown',
        recorded_at: '2026-12-07T10:15:00.123Z',
        outcome: 'incorrect',
        score: 0,
        hints_used: 2,
        wrong_answers: 3,
        duration_seconds: 90,
        attempt_id: 'attempt-3'
      }
    ]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    const expectedDate = new Date('2026-12-07T10:15:00.123Z').toLocaleString();
    expect(content).toContain(expectedDate);
  });

  it('d. two rows for same lesson render as "Attempt 1" and "Attempt 2" in one card', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([
      {
        lesson_id: 'db_slowdown',
        recorded_at: '2026-12-07T09:00:00.123Z',
        outcome: 'incorrect',
        score: 0,
        hints_used: 1,
        wrong_answers: 2,
        duration_seconds: 80,
        attempt_id: 'attempt-4'
      },
      {
        lesson_id: 'db_slowdown',
        recorded_at: '2026-12-07T10:15:00.123Z',
        outcome: 'correct',
        score: 95,
        hints_used: 0,
        wrong_answers: 0,
        duration_seconds: 85,
        attempt_id: 'attempt-5'
      }
    ]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    
    // Should have one card with both attempts
    expect(content).toContain('Attempt 1:');
    expect(content).toContain('Attempt 2:');
    expect(content).toContain('Runaway Database Query');
    
    // Count how many times the lesson title appears (should be once per card)
    const titleMatches = content.match(/Runaway Database Query/g);
    expect(titleMatches).toBeTruthy();
    expect(titleMatches.length).toBe(1); // Only one card for this lesson
  });

  it('e. unknown lesson_id renders the raw id', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([
      {
        lesson_id: 'unknown_lesson_xyz',
        recorded_at: '2026-12-07T10:15:00.123Z',
        outcome: 'correct',
        score: 75,
        hints_used: 1,
        wrong_answers: 1,
        duration_seconds: 110,
        attempt_id: 'attempt-6'
      }
    ]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    expect(content).toContain('unknown_lesson_xyz');
  });

  it('f. empty array renders "No results yet" message', async () => {
    mockApi.fetchStudentResults.mockResolvedValue([]);

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    expect(content).toContain('No results yet');
  });

  it('g. rejected fetch renders "Failed to load results"', async () => {
    mockApi.fetchStudentResults.mockRejectedValue(new Error('Network error'));

    await openMyResults();

    const content = document.getElementById('my-results-content').innerHTML;
    expect(content).toContain('Failed to load results');
  });
});
