/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createModulesScreen } from '../src/modules-screen.js';

// Fixture: 2 modules with minimal data
const FIXTURE = [
  {
    id: 'm1',
    title: 'First Module',
    summary: 'First summary',
    estimatedMinutes: 5,
    slug: 'first-module',
    goal: 'Learn first',
    sections: [{ type: 'p', text: 'Content 1' }],
    takeaways: ['Take 1'],
    prepares: { skills: [], lessons: [] },
    quiz: [
      { prompt: 'Q1?', options: [{ text: 'A', note: 'Note A' }, { text: 'B', note: 'Note B' }], correctIndex: 0, tier: 'reading' },
      { prompt: 'Q2?', options: [{ text: 'C', note: 'Note C' }, { text: 'D', note: 'Note D' }], correctIndex: 1, tier: 'reading' }
    ]
  },
  {
    id: 'm2',
    title: 'Second Module',
    summary: 'Second summary',
    estimatedMinutes: 3,
    slug: 'second-module',
    goal: 'Learn second',
    sections: [{ type: 'p', text: 'Content 2' }],
    takeaways: ['Take 2'],
    prepares: { skills: [], lessons: [] },
    quiz: [
      { prompt: 'Q3?', options: [{ text: 'E', note: 'Note E' }, { text: 'F', note: 'Note F' }], correctIndex: 1, tier: 'reading' }
    ]
  }
];

function createFakeStorage() {
  const data = {};
  return {
    markOpened: vi.fn((id) => {
      data[`${id}_openedAt`] = new Date().toISOString();
      return { ok: true };
    }),
    setRead: vi.fn((id, val) => {
      if (val) data[`${id}_readAt`] = new Date().toISOString();
      else delete data[`${id}_readAt`];
      return { ok: true };
    }),
    recordQuiz: vi.fn((id, correct, total) => {
      data[`${id}_quizAt`] = new Date().toISOString();
      data[`${id}_quizCorrect`] = correct;
      data[`${id}_quizTotal`] = total;
      return { ok: true };
    }),
    stateOf: vi.fn((id) => {
      const hasQuiz = !!data[`${id}_quizAt`];
      const hasRead = !!data[`${id}_readAt`];
      const hasOpened = !!data[`${id}_openedAt`];
      if (hasQuiz && hasRead) return 'completed';
      if (hasRead) return 'read';
      if (hasOpened) return 'in-progress';
      return 'not-started';
    }),
    getEntry: vi.fn((id) => {
      const entry = {};
      if (data[`${id}_openedAt`]) entry.openedAt = data[`${id}_openedAt`];
      if (data[`${id}_readAt`]) entry.readAt = data[`${id}_readAt`];
      if (data[`${id}_quizAt`]) entry.quizAt = data[`${id}_quizAt`];
      return Object.keys(entry).length > 0 ? entry : undefined;
    }),
    resetAll: vi.fn(() => {
      Object.keys(data).forEach(k => delete data[k]);
      return { ok: true };
    }),
    _data: data
  };
}

function createThrowingStorage() {
  return {
    markOpened: vi.fn(() => { return { ok: false }; }),
    setRead: vi.fn(() => { return { ok: false }; }),
    recordQuiz: vi.fn(() => { return { ok: false }; }),
    stateOf: vi.fn(() => { throw new Error('Storage error'); }),
    getEntry: vi.fn(() => { throw new Error('Storage error'); }),
    resetAll: vi.fn(() => { return { ok: false }; })
  };
}

describe('createModulesScreen', () => {
  let root, storage, deps, screen;

  beforeEach(() => {
    root = document.createElement('div');
    storage = createFakeStorage();
    deps = {
      root,
      modules: FIXTURE,
      glossary: {},
      skills: [],
      lessons: [],
      storage,
      onOpenSkill: vi.fn(),
      onOpenLesson: vi.fn()
    };
    screen = createModulesScreen(deps);
  });

  it('list renders both cards', () => {
    screen.showList();
    expect(root.textContent).toContain('First Module');
    expect(root.textContent).toContain('Second Module');
    expect(screen.getView()).toBe('list');
  });

  it('open -> viewer with h1', () => {
    screen.showModule('m1');
    expect(screen.getView()).toBe('viewer');
    expect(root.querySelector('h1')?.textContent).toContain('First Module');
  });

  it('Prev disabled on first, Next moves to second', () => {
    screen.showModule('m1');
    const buttons = Array.from(root.querySelectorAll('button'));
    const prev = buttons.find(b => b.textContent === 'Previous');
    const next = buttons.find(b => b.textContent === 'Next');
    expect(prev?.disabled).toBe(true);
    expect(next?.disabled).toBe(false);
    next?.click();
    expect(screen.getView()).toBe('viewer');
    expect(root.querySelector('h1')?.textContent).toContain('Second Module');
  });

  it('mark-as-read persists in storage and toggles', () => {
    screen.showModule('m1');
    const toggle = root.querySelector('.toggle-read');
    toggle?.click();
    expect(storage.setRead).toHaveBeenCalledWith('m1', true);
    expect(storage._data['m1_readAt']).toBeDefined();
    
    // After re-render, button should now toggle to false
    const unmark = root.querySelector('.toggle-read');
    unmark?.click();
    expect(storage.setRead).toHaveBeenCalledWith('m1', false);
    expect(storage._data['m1_readAt']).toBeUndefined();
  });

  it('take quiz -> answer all questions -> storage has quizAt AND readAt and stateOf is completed', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    expect(screen.getView()).toBe('quiz');
    
    // Answer Q1 correctly
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    
    // Click Next question
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next?.click();
    
    // Answer Q2 correctly
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    
    expect(storage.recordQuiz).toHaveBeenCalledWith('m1', 2, 2);
    expect(storage.setRead).toHaveBeenCalledWith('m1', true);
    expect(storage._data['m1_quizAt']).toBeDefined();
    expect(storage._data['m1_readAt']).toBeDefined();
    expect(storage.stateOf('m1')).toBe('completed');
  });

  it('quiz summary only after "See results"', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    const next1 = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next1?.click();
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    
    expect(root.textContent).not.toContain('got');
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    expect(root.textContent).toContain('got');
  });

  it('Try again resets', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    const next1 = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next1?.click();
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    const retry = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Try again'));
    retry?.click();
    expect(root.textContent).toContain('Question 1');
    expect(screen.getView()).toBe('quiz');
  });

  it('Next module on last module returns to list', () => {
    screen.showModule('m2');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt?.click();
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next module'));
    next?.click();
    expect(screen.getView()).toBe('list');
  });

  it('reset needs Confirm and clears storage', () => {
    storage.setRead('m1', true);
    screen.showList();
    
    const reset = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Reset'));
    reset?.click();
    
    // Should show confirmation UI
    expect(root.textContent).toContain('Confirm');
    expect(storage.resetAll).not.toHaveBeenCalled();
    
    // Click Confirm
    const confirm = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Confirm');
    confirm?.click();
    expect(storage.resetAll).toHaveBeenCalled();
  });

  it('storage that throws: everything works and list shows notice', () => {
    const throwing = createThrowingStorage();
    const badDeps = { ...deps, storage: throwing };
    const badScreen = createModulesScreen(badDeps);
    
    badScreen.showList();
    expect(root.textContent).toContain("Progress");
    
    badScreen.showModule('m1');
    expect(badScreen.getView()).toBe('viewer');
    
    const toggle = root.querySelector('.toggle-read');
    toggle?.click();
    expect(throwing.setRead).toHaveBeenCalled();
  });

  it('fetch stubbed with spy is never called', () => {
    const fetchSpy = vi.spyOn(global, 'fetch');
    screen.showList();
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt?.click();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('unknown id returns to list', () => {
    screen.showModule('unknown');
    expect(screen.getView()).toBe('list');
  });
});
