/**
 * tests/quiz-submit-behavior.test.js
 * Tests for submitDiagnosis() behavior in Quiz Mode regarding result saving.
 * 
 * These tests call the real submitDiagnosis() function using _testSetSimState
 * to inject a properly constructed simState.
 */

/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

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
  getStudentNPM: vi.fn(),
  getSessionToken: vi.fn(() => 'mock-token'),
  getCurrentMode: vi.fn(),
  getStudentName: vi.fn(),
  getCurrentRole: vi.fn(() => 'student'),
  getStudentDisplayName: vi.fn(() => 'Test S.'),
  setStudentSession: vi.fn(),
  clearStudentSession: vi.fn(),
  setInstructorToken: vi.fn(),
  getInstructorToken: vi.fn(() => null),
  clearInstructorToken: vi.fn(),
}));

describe('submitDiagnosis() — Real function integration tests', () => {
  let mockApi, mockAuth;
  let submitDiagnosis, pickDiagOption, _testSetSimState;
  let createInitialState, LESSONS;

  beforeEach(async () => {
    // Set up DOM elements needed by submitDiagnosis, updateGlobalNav, and renderLogs
    document.body.innerHTML = `
      <div id="diag-result"></div>
      <button id="diag-submit-btn"></button>
      <div id="log-box"></div>
      <div id="gnav-sim-ctx"></div>
      <div id="gnav-mode-teach"></div>
      <div id="gnav-mode-quiz"></div>
      <div id="gnav-score-teach"></div>
      <div id="gnav-score-quiz"></div>
      <div id="gnav-auth-slot"></div>
      <div id="gnav-guest-links"></div>
      <div id="gnav-profile" class="hidden">
        <span id="gnav-profile-name"></span>
        <span id="gnav-role-badge"></span>
        <div id="gnav-profile-meta"></div>
        <span id="gnav-attempts"></span>
        <button id="gnav-my-results-btn"></button>
      </div>
      <div id="gnav-landing-nav"></div>
      <div id="sc-tally" class="hidden"></div>
    `;

    global.sessionStorage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    global.localStorage = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    global.alert = vi.fn();

    // Import mocked modules
    mockApi = await import('../src/api.js');
    mockAuth = await import('../src/auth.js');

    // Reset all mocks
    vi.clearAllMocks();

    // Mock recordResult to succeed
    mockApi.recordResult.mockResolvedValue({
      ok: true,
      bestScore: 85
    });

    // Import engine for createInitialState and lessons
    const engineModule = await import('../src/engine.js');
    createInitialState = engineModule.createInitialState;
    
    const lessonsModule = await import('../src/lessons.js');
    LESSONS = lessonsModule.LESSONS;

    // Import app module and get functions
    const appModule = await import('../src/app.js');
    submitDiagnosis = appModule.submitDiagnosis;
    pickDiagOption = appModule.pickDiagOption;
    _testSetSimState = appModule._testSetSimState;
  });

  it('a. Quiz mode, incorrect option: api.recordResult not called, no #diag-score-display, "Not quite" message shown, wrongAnswers is 1', async () => {
    // Setup auth for quiz mode
    mockAuth.getCurrentMode.mockReturnValue('quiz');
    mockAuth.getStudentNPM.mockReturnValue('2200550001');
    mockAuth.getStudentName.mockReturnValue('Test Student');

    // Get a real lesson and create state
    const lesson = LESSONS.find(l => l.id === 'ddos_edge');
    const simState = createInitialState(lesson, 'internet', 'quiz');
    
    // Find an incorrect option
    const incorrectOption = lesson.options.find(o => !o.correct);
    if (!incorrectOption) throw new Error('No incorrect option found in lesson');

    // Inject state and set up DOM for diagnosis options
    _testSetSimState(simState);
    
    // Add diagnosis option elements
    const diagOptions = document.getElementById('diag-result').parentElement;
    lesson.options.forEach(opt => {
      const div = document.createElement('div');
      div.className = 'diag-option';
      div.dataset.id = opt.id;
      diagOptions.appendChild(div);
    });

    // Pick incorrect option and submit
    pickDiagOption(incorrectOption.id);
    await submitDiagnosis();

    // Verify recordResult was NOT called
    expect(mockApi.recordResult).not.toHaveBeenCalled();

    // Verify no score display element exists
    expect(document.getElementById('diag-score-display')).toBeNull();

    // Verify "Not quite" message is shown
    const resultEl = document.getElementById('diag-result');
    expect(resultEl.textContent).toContain('Not quite');

    // Verify wrongAnswers was incremented
    expect(simState.wrongAnswers).toBe(1);
  });

  it('b. Quiz mode, incorrect then correct: recordResult called once with outcome=correct, hintsUsed=0, wrongAnswers=1', async () => {
    // Setup auth for quiz mode
    mockAuth.getCurrentMode.mockReturnValue('quiz');
    mockAuth.getStudentNPM.mockReturnValue('2200550001');
    mockAuth.getStudentName.mockReturnValue('Test Student');

    // Get a real lesson and create state
    const lesson = LESSONS.find(l => l.id === 'ddos_edge');
    const simState = createInitialState(lesson, 'internet', 'quiz');
    
    // Find incorrect and correct options
    const incorrectOption = lesson.options.find(o => !o.correct);
    const correctOption = lesson.options.find(o => o.correct);
    if (!incorrectOption || !correctOption) {
      throw new Error('Missing incorrect or correct option');
    }

    // Inject state and set up DOM for diagnosis options
    _testSetSimState(simState);
    
    // Add diagnosis option elements
    const diagOptions = document.getElementById('diag-result').parentElement;
    lesson.options.forEach(opt => {
      const div = document.createElement('div');
      div.className = 'diag-option';
      div.dataset.id = opt.id;
      diagOptions.appendChild(div);
    });

    // First: pick incorrect option and submit
    pickDiagOption(incorrectOption.id);
    await submitDiagnosis();

    // Verify recordResult was NOT called after incorrect answer
    expect(mockApi.recordResult).not.toHaveBeenCalled();
    expect(simState.wrongAnswers).toBe(1);

    // Second: pick correct option and submit
    pickDiagOption(correctOption.id);
    await submitDiagnosis();

    // Verify recordResult was called exactly once
    expect(mockApi.recordResult).toHaveBeenCalledTimes(1);

    // Verify it was called with correct parameters
    const call = mockApi.recordResult.mock.calls[0];
    expect(call[0]).toBe('ddos_edge'); // lessonId
    expect(call[1]).toBe('correct'); // outcome
    expect(call[2]).toBe(0); // hintsUsed
    expect(call[3]).toBe(1); // wrongAnswers
    // Note: not asserting attemptId (call[4]) as it's private module state
  });

  it('c. Quiz mode, correct option first: recordResult called once with wrongAnswers=0, "Score this attempt: 100 / 100" shown', async () => {
    // Setup auth for quiz mode
    mockAuth.getCurrentMode.mockReturnValue('quiz');
    mockAuth.getStudentNPM.mockReturnValue('2200550001');
    mockAuth.getStudentName.mockReturnValue('Test Student');

    // Get a real lesson and create state
    const lesson = LESSONS.find(l => l.id === 'ddos_edge');
    const simState = createInitialState(lesson, 'internet', 'quiz');
    
    // Find correct option
    const correctOption = lesson.options.find(o => o.correct);
    if (!correctOption) throw new Error('No correct option found');

    // Inject state and set up DOM for diagnosis options
    _testSetSimState(simState);
    
    // Add diagnosis option elements
    const diagOptions = document.getElementById('diag-result').parentElement;
    lesson.options.forEach(opt => {
      const div = document.createElement('div');
      div.className = 'diag-option';
      div.dataset.id = opt.id;
      diagOptions.appendChild(div);
    });

    // Pick correct option and submit
    pickDiagOption(correctOption.id);
    await submitDiagnosis();

    // Verify recordResult was called once
    expect(mockApi.recordResult).toHaveBeenCalledTimes(1);

    // Verify it was called with wrongAnswers=0
    const call = mockApi.recordResult.mock.calls[0];
    expect(call[3]).toBe(0); // wrongAnswers

    // Verify score display shows perfect score
    const resultEl = document.getElementById('diag-result');
    expect(resultEl.textContent).toContain('Score this attempt: 100 / 100');
  });

  it('d. Teach mode, any option: recordResult not called, localStorage.setItem called with key starting "nw_teach_"', async () => {
    // Setup auth for teach mode
    mockAuth.getCurrentMode.mockReturnValue('teach');
    mockAuth.getStudentNPM.mockReturnValue(null); // No NPM in teach mode
    mockAuth.getStudentName.mockReturnValue(null);

    // Get a real lesson and create state
    const lesson = LESSONS.find(l => l.id === 'ddos_edge');
    const simState = createInitialState(lesson, 'internet', 'teach');
    
    // Find any option (correct or incorrect doesn't matter in teach mode)
    const anyOption = lesson.options[0];

    // Inject state and set up DOM for diagnosis options
    _testSetSimState(simState);
    
    // Add diagnosis option elements
    const diagOptions = document.getElementById('diag-result').parentElement;
    lesson.options.forEach(opt => {
      const div = document.createElement('div');
      div.className = 'diag-option';
      div.dataset.id = opt.id;
      diagOptions.appendChild(div);
    });

    // Clear localStorage mock
    global.localStorage.setItem.mockClear();

    // Pick option and submit
    pickDiagOption(anyOption.id);
    await submitDiagnosis();

    // Verify recordResult was NOT called
    expect(mockApi.recordResult).not.toHaveBeenCalled();

    // Verify localStorage.setItem was called with teach mode key
    expect(global.localStorage.setItem).toHaveBeenCalled();
    const setItemCalls = global.localStorage.setItem.mock.calls;
    const teachCall = setItemCalls.find(call => call[0].startsWith('nw_teach_'));
    expect(teachCall).toBeTruthy();
    expect(teachCall[0]).toBe('nw_teach_ddos_edge');
  });

  afterEach(() => {
    delete global.sessionStorage;
    delete global.localStorage;
    delete global.alert;
  });
});
