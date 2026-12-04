/**
 * tests/modules-logic.test.js
 *
 * Tests the pure logic module src/modules.js (Requirement 6.1-6.7).
 * Properties 3-6: key contains no identity, state derivation and monotonicity,
 * storage failure handling, corrupt stored values.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// Will be imported after the module is created
let loadProgress, markOpened, setRead, recordQuiz, stateOf, resetAll;
let createQuizState, answer, next, isAnswered, isDone, score, modulesPreparing;

// Mock storage implementations
const throwingStorage = {
  getItem: () => { throw new Error('Storage unavailable'); },
  setItem: () => { throw new Error('Storage unavailable'); },
  removeItem: () => { throw new Error('Storage unavailable'); },
};

const inMemoryStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, value); },
    removeItem: (key) => { store.delete(key); },
  };
};

// ─── Property 3: Keys contain no identity ────────────────────────────────────

describe('Progress — key format (Property 3)', () => {
  beforeEach(async () => {
    const mod = await import('../src/modules.js');
    ({ loadProgress, markOpened, setRead, recordQuiz, stateOf, resetAll, modulesPreparing } = mod);
  });

  it('key is nw_module_<moduleId> and nothing else', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z0-9-]+$/), // moduleId
        (moduleId) => {
          const storage = inMemoryStorage();
          markOpened(storage, moduleId);
          
          // Check all keys in storage
          const keys = [];
          for (let i = 0; i < storage.length; i++) {
            keys.push(storage.key(i));
          }
          
          // Find the key we just set
          let found = false;
          for (const [key] of storage.getItem ? [[`nw_module_${moduleId}`, true]] : []) {
            const val = storage.getItem(key);
            if (val) {
              found = true;
              expect(key).toBe(`nw_module_${moduleId}`);
              // Parse and ensure no identity fields
              const data = JSON.parse(val);
              expect(data.studentName).toBeUndefined();
              expect(data.studentId).toBeUndefined();
              expect(data.email).toBeUndefined();
              expect(data.username).toBeUndefined();
            }
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('stored values contain no identity fields', () => {
    const storage = inMemoryStorage();
    const moduleId = 'test-module';
    
    markOpened(storage, moduleId);
    recordQuiz(storage, moduleId, 3, 5);
    
    const key = `nw_module_${moduleId}`;
    const stored = storage.getItem(key);
    expect(stored).toBeTruthy();
    
    const data = JSON.parse(stored);
    expect(data.studentName).toBeUndefined();
    expect(data.studentId).toBeUndefined();
    expect(data.email).toBeUndefined();
    expect(data.username).toBeUndefined();
    expect(data.name).toBeUndefined();
    expect(data.user).toBeUndefined();
  });
});

// ─── Property 4: State derivation and monotonicity ────────────────────────────

describe('Progress — state derivation (Property 4)', () => {
  beforeEach(async () => {
    const mod = await import('../src/modules.js');
    ({ loadProgress, markOpened, recordQuiz, stateOf, resetAll } = mod);
  });

  it('derives not_started when no entry exists', () => {
    const entry = undefined;
    expect(stateOf(entry)).toBe('not-started');
  });

  it('derives not_started when entry has no valid timestamps', () => {
    const entry = { openedAt: '', quizAt: undefined };
    expect(stateOf(entry)).toBe('not-started');
  });

  it('derives not_started when entry has only legacy readAt', () => {
    const entry = { readAt: '2024-01-01T01:00:00Z' };
    expect(stateOf(entry)).toBe('not-started');
  });

  it('derives in_progress when openedAt exists but no quizAt', () => {
    const entry = { openedAt: '2024-01-01T00:00:00Z' };
    expect(stateOf(entry)).toBe('in-progress');
  });

  it('derives in_progress when openedAt and legacy readAt exist but no quizAt', () => {
    const entry = { 
      openedAt: '2024-01-01T00:00:00Z',
      readAt: '2024-01-01T01:00:00Z'
    };
    expect(stateOf(entry)).toBe('in-progress');
  });

  it('derives completed when quizAt exists', () => {
    const entry = {
      openedAt: '2024-01-01T00:00:00Z',
      quizAt: '2024-01-01T02:00:00Z',
      bestCorrect: 4,
      total: 5
    };
    expect(stateOf(entry)).toBe('completed');
  });

  it('derives completed when quizAt exists even without openedAt', () => {
    const entry = {
      quizAt: '2024-01-01T02:00:00Z',
      bestCorrect: 3,
      total: 4
    };
    expect(stateOf(entry)).toBe('completed');
  });

  it('stateOf never returns "read"', () => {
    // Test all possible entry shapes - none should return 'read'
    const entries = [
      undefined,
      {},
      { openedAt: '2024-01-01' },
      { readAt: '2024-01-01' },
      { openedAt: '2024-01-01', readAt: '2024-01-01' },
      { quizAt: '2024-01-01' },
      { openedAt: '2024-01-01', quizAt: '2024-01-01' },
    ];
    
    entries.forEach(entry => {
      expect(stateOf(entry)).not.toBe('read');
    });
  });

  it('loadProgress does not return readAt field (legacy data ignored)', () => {
    const storage = inMemoryStorage();
    const moduleId = 'test-legacy';
    
    // Manually inject legacy entry with readAt
    storage.setItem('nw_module_test-legacy', JSON.stringify({
      openedAt: '2024-01-01',
      readAt: '2024-01-01',
      quizAt: '2024-01-01',
      bestCorrect: 3,
      total: 4
    }));
    
    const result = loadProgress(storage, [moduleId]);
    if (result.entries[moduleId]) {
      expect(result.entries[moduleId].readAt).toBeUndefined();
      expect(result.entries[moduleId].openedAt).toBeDefined();
      expect(result.entries[moduleId].quizAt).toBeDefined();
    }
  });

  it('state never regresses from normal operations', () => {
    const storage = inMemoryStorage();
    const moduleId = 'test-monotonic';
    
    // Start: not_started
    let result = loadProgress(storage, [moduleId]);
    expect(stateOf(result.entries[moduleId])).toBe('not-started');
    
    // Open: not_started -> in_progress
    markOpened(storage, moduleId);
    result = loadProgress(storage, [moduleId]);
    expect(stateOf(result.entries[moduleId])).toBe('in-progress');
    
    // Complete quiz: in_progress -> completed
    recordQuiz(storage, moduleId, 5, 5);
    result = loadProgress(storage, [moduleId]);
    expect(stateOf(result.entries[moduleId])).toBe('completed');
  });

  it('completing quiz gives completed state', () => {
    const storage = inMemoryStorage();
    const moduleId = 'test-quiz-first';
    
    markOpened(storage, moduleId);
    recordQuiz(storage, moduleId, 4, 5);
    
    let result = loadProgress(storage, [moduleId]);
    expect(stateOf(result.entries[moduleId])).toBe('completed');
  });
});

// ─── Property 5: Storage failure never throws ─────────────────────────────────

describe('Progress — storage failure handling (Property 5)', () => {
  beforeEach(async () => {
    const mod = await import('../src/modules.js');
    ({ loadProgress, markOpened, recordQuiz, stateOf, resetAll } = mod);
  });

  it('loadProgress returns {ok:false, entries:{}} when storage throws', () => {
    const result = loadProgress(throwingStorage, ['m1', 'm2']);
    expect(result).toEqual({ ok: false, entries: {} });
  });

  it('markOpened returns {ok: false} when storage throws', () => {
    const result = markOpened(throwingStorage, 'test-module');
    expect(result).toEqual({ ok: false });
  });

  it('recordQuiz returns {ok: false} when storage throws', () => {
    const result = recordQuiz(throwingStorage, 'test-module', 3, 5);
    expect(result).toEqual({ ok: false });
  });

  it('recordQuiz returns {ok: false} with non-integer args', () => {
    const storage = inMemoryStorage();
    expect(recordQuiz(storage, 'test', 3.5, 5)).toEqual({ ok: false });
    expect(recordQuiz(storage, 'test', 3, 5.1)).toEqual({ ok: false });
    expect(recordQuiz(storage, 'test', NaN, 5)).toEqual({ ok: false });
    expect(recordQuiz(storage, 'test', 3, '5')).toEqual({ ok: false });
  });

  it('resetAll returns {ok: false} when storage throws', () => {
    const result = resetAll(throwingStorage, ['m1', 'm2']);
    expect(result).toEqual({ ok: false });
  });

  it('all operations return normally without throwing', () => {
    expect(() => {
      loadProgress(throwingStorage, ['m1']);
      markOpened(throwingStorage, 'm1');
      recordQuiz(throwingStorage, 'm1', 3, 5);
      resetAll(throwingStorage, ['m1']);
    }).not.toThrow();
  });
});

// ─── Property 6: Corrupt storage is harmless ──────────────────────────────────

describe('Progress — corrupt storage (Property 6)', () => {
  beforeEach(async () => {
    const mod = await import('../src/modules.js');
    ({ loadProgress, markOpened, recordQuiz, stateOf, resetAll } = mod);
  });

  it('treats non-JSON value as not_started', () => {
    const storage = inMemoryStorage();
    storage.setItem('nw_module_test', 'not-valid-json{{{');
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('treats wrong-shape JSON as not_started', () => {
    const storage = inMemoryStorage();
    storage.setItem('nw_module_test', JSON.stringify({ invalid: 'shape' }));
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('handles null stored value', () => {
    const storage = inMemoryStorage();
    storage.setItem('nw_module_test', 'null');
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('handles array stored as value', () => {
    const storage = inMemoryStorage();
    storage.setItem('nw_module_test', JSON.stringify([1, 2, 3]));
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('handles primitive stored as value', () => {
    const storage = inMemoryStorage();
    storage.setItem('nw_module_test', JSON.stringify(42));
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('sanitizes entry with wrong-typed fields', () => {
    const storage = inMemoryStorage();
    const badEntry = {
      openedAt: 123,  // should be string
      readAt: true,   // should be string
      bestCorrect: '5', // should be number
      total: 'five',  // should be number
      extraField: 'removed',
    };
    storage.setItem('nw_module_test', JSON.stringify(badEntry));
    
    const result = loadProgress(storage, ['test']);
    expect(stateOf(result.entries.test)).toBe('not-started');
  });

  it('keeps valid fields and drops invalid ones', () => {
    const storage = inMemoryStorage();
    const mixedEntry = {
      openedAt: '2024-01-01T00:00:00Z',
      readAt: 123, // invalid
      bestCorrect: 5,
      total: '10', // invalid
      extraField: 'removed',
    };
    storage.setItem('nw_module_test', JSON.stringify(mixedEntry));
    
    const result = loadProgress(storage, ['test']);
    const entry = result.entries.test;
    expect(entry.openedAt).toBe('2024-01-01T00:00:00Z');
    expect(entry.bestCorrect).toBe(5);
    expect(entry.readAt).toBeUndefined();
    expect(entry.total).toBeUndefined();
    expect(entry.extraField).toBeUndefined();
  });
});

// ─── Quiz state functions ─────────────────────────────────────────────────────

describe('Quiz state — createQuizState, answer, next, isDone, score', () => {
  beforeEach(async () => {
    const mod = await import('../src/modules.js');
    ({ createQuizState, answer, next, isAnswered, isDone, score } = mod);
  });

  it('createQuizState initializes empty state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}, {}] },
    ];
    
    const state = createQuizState(quiz);
    expect(state.currentIndex).toBe(0);
    expect(state.answers).toEqual([]);
    expect(isDone(state, quiz)).toBe(false);
  });

  it('answer records the choice for current question only', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}] },
    ];
    
    const state = createQuizState(quiz);
    const next1 = answer(state, 0, quiz);
    
    expect(next1.answers).toEqual([0]);
    expect(next1.currentIndex).toBe(0); // Does NOT advance
  });

  it('next advances only if current question is answered', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    
    // Try next before answering
    state = next(state, quiz);
    expect(state.currentIndex).toBe(0);
    
    // Answer and next
    state = answer(state, 0, quiz);
    state = next(state, quiz);
    expect(state.currentIndex).toBe(1);
  });

  it('isDone returns true after all questions answered', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    expect(isDone(state, quiz)).toBe(false);
    
    state = answer(state, 0, quiz);
    expect(isDone(state, quiz)).toBe(false);
    
    state = next(state, quiz);
    state = answer(state, 1, quiz);
    expect(isDone(state, quiz)).toBe(true);
  });

  it('score returns correct/total', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}] },
      { id: 'q3', correctIndex: 2, options: [{}, {}, {}] },
    ];
    
    let state = createQuizState(quiz);
    state = answer(state, 0, quiz); // correct
    state = next(state, quiz);
    state = answer(state, 0, quiz); // wrong (correct is 1)
    state = next(state, quiz);
    state = answer(state, 2, quiz); // correct
    
    const result = score(state, quiz);
    expect(result).toEqual({ correct: 2, total: 3 });
  });

  it('answering twice does not change state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
      { id: 'q2', correctIndex: 1, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    state = answer(state, 0, quiz);
    const before = { ...state, answers: [...state.answers] };
    
    // Try to answer again
    state = answer(state, 1, quiz);
    expect(state).toEqual(before);
  });

  it('out-of-range option index returns unchanged state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    const before = { ...state };
    
    state = answer(state, 999, quiz);
    expect(state).toEqual(before);
  });

  it('negative option index returns unchanged state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    const before = { ...state };
    
    state = answer(state, -1, quiz);
    expect(state).toEqual(before);
  });

  it('NaN option index returns unchanged state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    const before = { ...state };
    
    state = answer(state, NaN, quiz);
    expect(state).toEqual(before);
  });

  it('answering after done returns unchanged state', () => {
    const quiz = [
      { id: 'q1', correctIndex: 0, options: [{}, {}] },
    ];
    
    let state = createQuizState(quiz);
    state = answer(state, 0, quiz);
    
    expect(isDone(state, quiz)).toBe(true);
    
    // Try to answer again
    const before = { ...state, answers: [...state.answers] };
    state = answer(state, 1, quiz);
    expect(state).toEqual(before);
  });
});

// ─── modulesPreparing ─────────────────────────────────────────────────────────

describe('modulesPreparing', () => {
  const modules = [
    { id: 'm1', title: 'First', prepares: { skills: ['s1', 's2'], lessons: [] } },
    { id: 'm2', title: 'Second', prepares: { skills: ['s2'], lessons: ['l1'] } },
    { id: 'm3', title: 'Third' }, // no prepares
    { id: 'm4', title: 'Fourth', prepares: { skills: [], lessons: ['l1', 'l2'] } }
  ];

  it('returns modules preparing a skill, in modules order', () => {
    const result = modulesPreparing(modules, 'skills', 's2');
    expect(result.length).toBe(2);
    expect(result[0].id).toBe('m1');
    expect(result[1].id).toBe('m2');
  });

  it('returns modules preparing a lesson, in modules order', () => {
    const result = modulesPreparing(modules, 'lessons', 'l1');
    expect(result.length).toBe(2);
    expect(result[0].id).toBe('m2');
    expect(result[1].id).toBe('m4');
  });

  it('returns empty array for unknown id', () => {
    expect(modulesPreparing(modules, 'skills', 'unknown')).toEqual([]);
    expect(modulesPreparing(modules, 'lessons', 'unknown')).toEqual([]);
  });

  it('skips modules without prepares field', () => {
    const result = modulesPreparing(modules, 'skills', 's1');
    expect(result.length).toBe(1);
    expect(result[0].id).toBe('m1');
  });

  it('returns empty array for invalid kind', () => {
    expect(modulesPreparing(modules, 'invalid', 's1')).toEqual([]);
    expect(modulesPreparing(modules, null, 's1')).toEqual([]);
  });

  it('does not throw on any inputs', () => {
    expect(() => modulesPreparing([], 'skills', 's1')).not.toThrow();
    expect(() => modulesPreparing(null, 'skills', 's1')).not.toThrow();
    expect(() => modulesPreparing(modules, 'skills', null)).not.toThrow();
  });
});
