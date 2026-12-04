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
  const map = new Map();
  return {
    getItem: vi.fn((key) => map.get(key) || null),
    setItem: vi.fn((key, value) => map.set(key, value)),
    removeItem: vi.fn((key) => map.delete(key)),
    _map: map
  };
}

function createThrowingStorage() {
  return {
    getItem: vi.fn(() => { throw new Error('Storage error'); }),
    setItem: vi.fn(() => { throw new Error('Storage error'); }),
    removeItem: vi.fn(() => { throw new Error('Storage error'); })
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

  it('opening a module and going back does NOT make it completed', () => {
    screen.showModule('m1');
    expect(screen.getView()).toBe('viewer');
    
    // Go back without doing anything
    const back = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Back'));
    back?.click();
    expect(screen.getView()).toBe('list');
    
    // Module should be "In progress" (not completed or not-started)
    const badge = root.querySelector('.module-badge');
    expect(badge.textContent).toContain('In progress');
  });

  it('take quiz -> answer all questions -> storage has quizAt but NOT readAt and state is completed', () => {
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
    
    // Click See results
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    expect(storage.setItem).toHaveBeenCalled();
    const stored = JSON.parse(storage._map.get('nw_module_m1'));
    expect(stored.quizAt).toBeDefined();
    expect(stored.readAt).toBeUndefined();
    expect(stored.bestCorrect).toBe(2);
    expect(stored.total).toBe(2);
    
    // For first module, should show "Next module", not "Back to list"
    // Click Back to module to go to viewer
    const backToModule = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back to module');
    backToModule?.click();
    expect(screen.getView()).toBe('viewer');
    
    // Now go back to list
    const backToList = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Back'));
    backToList?.click();
    
    expect(screen.getView()).toBe('list');
    const badge = root.querySelector('.module-badge');
    expect(badge.textContent).toContain('Completed');
    expect(root.textContent).toContain('1 of 2 completed');
  });

  it('module becomes Completed immediately when last question is answered, before clicking See results', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    
    // Answer Q1
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next?.click();
    
    // Answer Q2 (last question)
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    
    // WITHOUT clicking "See results", go back to list
    screen.showList();
    
    // Module should be "Completed"
    const badge = root.querySelector('.module-badge');
    expect(badge.textContent).toContain('Completed');
    
    // Storage should have quizAt
    const stored = JSON.parse(storage._map.get('nw_module_m1'));
    expect(stored.quizAt).toBeDefined();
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

  it('Quiz summary on first module shows Next module and clicking opens m2', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    
    // Answer first question
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt1?.click();
    const nextQ = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next question'));
    nextQ?.click();
    
    // Answer second question
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    // Summary should show "Next module" (not "Back to list")
    expect(root.textContent).toContain('Next module');
    expect(root.textContent).not.toContain('Back to list');
    
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Next module');
    next?.click();
    
    // Should open m2
    expect(screen.getView()).toBe('viewer');
    expect(root.textContent).toContain('Second Module');
  });

  it('Quiz summary on last module shows Back to list and clicking returns to list', () => {
    screen.showModule('m2');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt?.click();
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    // Summary should show "Back to list" (not "Next module")
    expect(root.textContent).toContain('Back to list');
    expect(root.textContent).not.toContain('Next module');
    
    const backToList = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back to list');
    backToList?.click();
    expect(screen.getView()).toBe('list');
  });

  it('setReturnHandler makes module viewer show Back button that calls handler', () => {
    let handlerCalled = false;
    screen.setReturnHandler(() => { handlerCalled = true; });
    screen.showModule('m1');
    
    // Should show "Back" not "Back to list"
    const backBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back' && !b.textContent.includes('to'));
    expect(backBtn).toBeTruthy();
    expect(root.textContent).not.toContain('Back to list');
    
    // Clicking calls handler and does NOT show list
    backBtn?.click();
    expect(handlerCalled).toBe(true);
    expect(screen.getView()).toBe('viewer'); // Still in viewer
  });

  it('Previous/Next preserve custom Back label after setReturnHandler', () => {
    screen.setReturnHandler(() => {});
    screen.showModule('m1');
    
    // Should show "Back"
    expect(root.textContent).toContain('Back');
    expect(root.textContent).not.toContain('Back to list');
    
    // Click Next to m2
    const nextBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Next');
    nextBtn?.click();
    
    // Still shows "Back" not "Back to list"
    expect(root.textContent).toContain('Back');
    expect(root.textContent).not.toContain('Back to list');
  });

  it('setReturnHandler(null) restores Back to list behavior', () => {
    screen.setReturnHandler(() => {});
    screen.showModule('m1');
    expect(root.textContent).toContain('Back');
    
    // Clear handler
    screen.setReturnHandler(null);
    screen.showModule('m1');
    
    // Should show "Back to list"
    const backToListBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back to list');
    expect(backToListBtn).toBeTruthy();
    
    // Clicking shows list
    backToListBtn?.click();
    expect(screen.getView()).toBe('list');
  });

  it('reset needs Confirm and clears storage', () => {
    // Pre-populate m1 as read
    storage._map.set('nw_module_m1', JSON.stringify({ readAt: new Date().toISOString() }));
    
    screen.showList();
    
    const reset = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Reset'));
    reset?.click();
    
    // Should show confirmation UI
    expect(root.textContent).toContain('Confirm');
    expect(storage.removeItem).not.toHaveBeenCalled();
    
    // Click Confirm
    const confirm = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Confirm');
    confirm?.click();
    expect(storage.removeItem).toHaveBeenCalled();
    
    // Assert no key starting with 'nw_module_' remains
    const moduleKeys = Array.from(storage._map.keys()).filter(k => k.startsWith('nw_module_'));
    expect(moduleKeys).toHaveLength(0);
    
    // Assert m1 card's badge now contains "Not started" (may have icon prefix)
    const m1Card = Array.from(root.querySelectorAll('.module-card')).find(c => c.textContent.includes('First Module'));
    const badge = m1Card?.querySelector('.module-badge');
    expect(badge?.textContent).toContain('Not started');
  });

  it('storage that throws: everything works and list shows notice', () => {
    const throwing = createThrowingStorage();
    const badDeps = { ...deps, storage: throwing };
    const badScreen = createModulesScreen(badDeps);
    
    // None of these should throw
    expect(() => badScreen.showList()).not.toThrow();
    expect(throwing.getItem).toHaveBeenCalled();
    
    // Storage notice should be present
    const notice = root.querySelector('.storage-notice');
    expect(notice).toBeTruthy();
    
    expect(() => badScreen.showModule('m1')).not.toThrow();
    expect(badScreen.getView()).toBe('viewer');
    
    // Complete whole quiz
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    expect(quizBtn).toBeTruthy();
    expect(() => quizBtn.click()).not.toThrow();
    
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    expect(opt1).toBeTruthy();
    expect(() => opt1.click()).not.toThrow();
    
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    expect(next).toBeTruthy();
    expect(() => next.click()).not.toThrow();
    
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    expect(opt2).toBeTruthy();
    expect(() => opt2.click()).not.toThrow();
    
    // See results and verify summary is shown
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    expect(seeResults).toBeTruthy();
    expect(() => seeResults.click()).not.toThrow();
    
    // Assert quiz summary is shown
    expect(root.textContent).toContain('got');
    expect(root.textContent).toContain('of 2');
    
    // Back to module
    const backToModule = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back to module');
    expect(backToModule).toBeTruthy();
    expect(() => backToModule.click()).not.toThrow();
    
    expect(() => badScreen.showList()).not.toThrow();
    
    const reset = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Reset'));
    expect(reset).toBeTruthy();
    expect(() => reset.click()).not.toThrow();
    
    const confirm = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Confirm');
    expect(confirm).toBeTruthy();
    expect(() => confirm.click()).not.toThrow();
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

  it('complete quiz on m1 -> back to list -> badge shows "Completed" and summary "1 of 2 completed"', () => {
    screen.showModule('m1');
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    
    // Answer both questions
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next?.click();
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    
    // See results
    const seeResults = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('See results'));
    seeResults?.click();
    
    // Click "Back to module" then navigate to list
    const backToModule = Array.from(root.querySelectorAll('button')).find(b => b.textContent === 'Back to module');
    backToModule?.click();
    
    screen.showList();
    
    expect(screen.getView()).toBe('list');
    expect(root.textContent).toContain('Completed');
    expect(root.textContent).toMatch(/1\s+of\s+2\s+completed/i);
  });

  it('open m1 without reading or quiz -> list shows "In progress"', () => {
    screen.showModule('m1');
    screen.showList();
    
    expect(root.textContent).toMatch(/in progress/i);
  });

  it('corrupt JSON in storage for m1 does not throw and shows "Not started"', () => {
    storage._map.set('nw_module_m1', '{not json');
    
    expect(() => screen.showList()).not.toThrow();
    expect(root.textContent).toContain('Not started');
  });

  it('works with real window.localStorage', () => {
    const realStorage = window.localStorage;
    realStorage.clear();
    
    const realDeps = { ...deps, storage: realStorage };
    const realScreen = createModulesScreen(realDeps);
    
    realScreen.showModule('m1');
    
    // Complete quiz
    const quizBtn = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('quiz'));
    quizBtn?.click();
    const opt1 = Array.from(root.querySelectorAll('.quiz-option button'))[0];
    opt1?.click();
    const next = Array.from(root.querySelectorAll('button')).find(b => b.textContent.includes('Next'));
    next?.click();
    const opt2 = Array.from(root.querySelectorAll('.quiz-option button'))[1];
    opt2?.click();
    
    const stored = JSON.parse(realStorage.getItem('nw_module_m1'));
    expect(stored.quizAt).toBeDefined();
    
    realStorage.clear();
  });

  it('with empty modules array shows "No modules yet" and does not throw', () => {
    const emptyDeps = { ...deps, modules: [] };
    const emptyScreen = createModulesScreen(emptyDeps);
    
    expect(() => emptyScreen.showList()).not.toThrow();
    expect(root.textContent).toContain('No modules yet');
  });
});
