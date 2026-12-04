/**
 * tests/modules-quiz.test.js
 *
 * Tests for renderQuiz from src/renderers/modules-quiz.js.
 * Verifies question rendering, answer states, labels, summary, focus, XSS prevention.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let renderQuiz, focusQuizFeedback, createQuizState, answer, next, isDone, score;
let document;

beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  document = dom.window.document;
  
  const quizMod = await import('../src/renderers/modules-quiz.js');
  renderQuiz = quizMod.renderQuiz;
  focusQuizFeedback = quizMod.focusQuizFeedback;
  
  const logicMod = await import('../src/modules.js');
  createQuizState = logicMod.createQuizState;
  answer = logicMod.answer;
  next = logicMod.next;
  isDone = logicMod.isDone;
  score = logicMod.score;
});

// ─── Fixture ──────────────────────────────────────────────────────────────────

const fixtureModule = {
  id: 'm0',
  title: 'Test Module',
  quiz: [
    {
      id: 'q1',
      tier: 'recall',
      prompt: 'What is {{term:nat}}?',
      options: [
        { id: 'a', text: 'Network Address Translation', note: 'Correct! NAT translates addresses.' },
        { id: 'b', text: 'Network Access Token', note: 'No, that is not what NAT stands for.' },
        { id: 'c', text: 'Node Activation Test', note: 'Incorrect.' }
      ],
      correctIndex: 0
    },
    {
      id: 'q2',
      tier: 'reading',
      prompt: 'Based on the evidence, what happened?',
      evidence: { type: 'text', text: 'Packet loss: 15%' },
      options: [
        { id: 'a', text: 'No issue', note: 'Wrong, there is packet loss.' },
        { id: 'b', text: 'Network congestion', note: 'Right, packet loss indicates congestion.' }
      ],
      correctIndex: 1
    },
    {
      id: 'q3',
      tier: 'synthesis',
      prompt: 'Which approach is best?',
      evidence: { type: 'figure', src: '/test.png', alt: 'Diagram', caption: 'Network topology' },
      options: [
        { id: 'a', text: 'Option A', note: 'Not optimal.' },
        { id: 'b', text: 'Option B', note: 'Correct choice.' }
      ],
      correctIndex: 1
    }
  ]
};

// ─── Options are Buttons ──────────────────────────────────────────────────────

describe('renderQuiz — options are buttons', () => {
  it('renders options as button elements', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const buttons = el.querySelectorAll('button[type="button"]');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('each option has button text matching option text', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Network Address Translation');
    expect(el.textContent).toContain('Network Access Token');
    expect(el.textContent).toContain('Node Activation Test');
  });
});

// ─── Before Answering ─────────────────────────────────────────────────────────

describe('renderQuiz — before answering', () => {
  it('no note text visible before answering', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).not.toContain('Correct! NAT translates addresses.');
    expect(el.textContent).not.toContain('No, that is not what NAT stands for.');
  });

  it('no "Correct answer" text before answering', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).not.toContain('Correct answer');
  });

  it('no "Your answer" text before answering', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).not.toContain('Your answer');
  });

  it('options are enabled before answering', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const container = document.createElement('div');
    container.appendChild(el);
    
    const optionButtons = Array.from(container.querySelectorAll('button')).filter(b => 
      b.textContent.includes('Network Address Translation') || 
      b.textContent.includes('Network Access Token') || 
      b.textContent.includes('Node Activation Test')
    );
    
    for (const btn of optionButtons) {
      expect(btn.disabled).toBe(false);
    }
  });
});

// ─── After Answering ──────────────────────────────────────────────────────────

describe('renderQuiz — after answering', () => {
  it('all options disabled after answering', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const container = document.createElement('div');
    container.appendChild(el);
    
    const optionButtons = Array.from(container.querySelectorAll('button')).filter(b => 
      b.textContent.includes('Network Address Translation') || 
      b.textContent.includes('Network Access Token') || 
      b.textContent.includes('Node Activation Test')
    );
    
    for (const btn of optionButtons) {
      expect(btn.disabled).toBe(true);
    }
  });

  it('all notes are visible after answering', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Correct! NAT translates addresses.');
    expect(el.textContent).toContain('No, that is not what NAT stands for.');
    expect(el.textContent).toContain('Incorrect.');
  });

  it('shows "Correct answer" label on correct option', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz); // Wrong answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Correct answer');
  });

  it('shows "Your answer (incorrect)" when wrong', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz); // Wrong answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Your answer (incorrect)');
  });

  it('shows "Your answer (correct)" when right', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz); // Correct answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Your answer (correct)');
  });

  it('shows "Correct." verdict when answer is right', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Correct.');
  });

  it('shows "Not quite." verdict when answer is wrong', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Not quite.');
  });

  it('feedback region has data-quiz-feedback attribute', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(feedback).toBeTruthy();
  });

  it('feedback region has tabindex="-1"', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(feedback.getAttribute('tabindex')).toBe('-1');
  });

  it('feedback region has aria-live="polite"', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(feedback.getAttribute('aria-live')).toBe('polite');
  });
});

// ─── Next Button ──────────────────────────────────────────────────────────────

describe('renderQuiz — next button', () => {
  it('shows "Next question" after answering first question', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Next question');
  });

  it('shows "See results" on last question', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('See results');
    expect(el.textContent).not.toContain('Next question');
  });

  it('calls onNext when Next question clicked', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => { called = true; }, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Next question');
    btn.click();
    
    expect(called).toBe(true);
  });

  it('calls onFinish when See results clicked', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => { called = true; }, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'See results');
    btn.click();
    
    expect(called).toBe(true);
  });
});

// ─── Summary ──────────────────────────────────────────────────────────────────

describe('renderQuiz — summary', () => {
  it('shows summary when isDone and showSummary is true', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('You got');
    expect(el.textContent).toContain('of');
  });

  it('does NOT show summary when isDone but showSummary is false', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    // Should show last question feedback, not summary
    expect(el.textContent).toContain('See results');
  });

  it('shows correct score in summary', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz); // correct
    state = next(state, fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz); // wrong
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz); // correct
    
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('You got 2 of 3');
  });

  it('summary has Try again button', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Try again');
  });

  it('summary has Next module button when hasNextModule is true', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      hasNextModule: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Next module');
    expect(el.textContent).not.toContain('Back to list');
  });

  it('summary has Back to list button when hasNextModule is false', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      hasNextModule: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Back to list');
    expect(el.textContent).not.toContain('Next module');
  });

  it('summary has Next module button when hasNextModule is not provided (default)', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Next module');
    expect(el.textContent).not.toContain('Back to list');
  });

  it('calls onNextModule when Back to list clicked on last module', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: true,
      hasNextModule: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => { called = true; }, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Back to list');
    expect(btn).toBeTruthy();
    btn.click();
    expect(called).toBe(true);
  });

  it('summary has Back to module button', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Back to module');
  });

  it('calls onRetry when Try again clicked', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => { called = true; }, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Try again');
    btn.click();
    
    expect(called).toBe(true);
  });

  it('calls onNextModule when Next module clicked', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => { called = true; }, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Next module');
    btn.click();
    
    expect(called).toBe(true);
  });

  it('calls onBackToModule when Back to module clicked', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    
    let called = false;
    const ctx = {
      glossary: {},
      showSummary: true,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => { called = true; } }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Back to module');
    btn.click();
    
    expect(called).toBe(true);
  });
});

// ─── Evidence Rendering ───────────────────────────────────────────────────────

describe('renderQuiz — evidence rendering', () => {
  it('renders text evidence in <pre class="quiz-evidence">', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz); // Go to q2
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const pre = el.querySelector('pre.quiz-evidence');
    expect(pre).toBeTruthy();
    expect(pre.textContent).toContain('Packet loss: 15%');
  });

  it('renders figure evidence via renderBlock', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz); // Go to q3
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const figure = el.querySelector('figure');
    expect(figure).toBeTruthy();
    expect(figure.querySelector('img')).toBeTruthy();
  });
});

// ─── Focus Function ───────────────────────────────────────────────────────────

describe('focusQuizFeedback', () => {
  it('focuses the feedback element when present', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.appendChild(el);
    
    focusQuizFeedback(el);
    
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(document.activeElement).toBe(feedback);
    
    document.body.removeChild(container);
  });

  it('does not throw when feedback not present', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    
    expect(() => focusQuizFeedback(el)).not.toThrow();
  });
});

// ─── XSS Prevention ───────────────────────────────────────────────────────────

describe('renderQuiz — XSS prevention', () => {
  it('renders <script> in prompt as literal text', () => {
    const maliciousModule = {
      id: 'm0',
      title: 'Test',
      quiz: [{
        id: 'q1',
        tier: 'recall',
        prompt: 'Question <script>alert("xss")</script> here',
        options: [
          { id: 'a', text: 'Answer', note: 'Note' }
        ],
        correctIndex: 0
      }]
    };
    
    const state = createQuizState(maliciousModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(maliciousModule, state, ctx);
    expect(el.textContent).toContain('<script>');
    expect(el.querySelector('script')).toBeNull();
  });

  it('no inline event handlers in output', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const container = document.createElement('div');
    container.appendChild(el);
    
    const allEls = container.querySelectorAll('*');
    for (const child of allEls) {
      const attrs = child.attributes;
      for (let i = 0; i < attrs.length; i++) {
        expect(attrs[i].name.startsWith('on')).toBe(false);
      }
    }
  });
});

// ─── Edge Cases ───────────────────────────────────────────────────────────────

describe('renderQuiz — edge cases', () => {
  it('empty quiz does not throw', () => {
    const emptyModule = { id: 'm0', title: 'Empty', quiz: [] };
    const state = createQuizState(emptyModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    expect(() => renderQuiz(emptyModule, state, ctx)).not.toThrow();
  });

  it('null state does not throw', () => {
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    expect(() => renderQuiz(fixtureModule, null, ctx)).not.toThrow();
  });

  it('renders message for empty quiz', () => {
    const emptyModule = { id: 'm0', title: 'Empty', quiz: [] };
    const state = createQuizState(emptyModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(emptyModule, state, ctx);
    expect(el.textContent.length).toBeGreaterThan(0);
  });
});

// ─── Handler Calls ────────────────────────────────────────────────────────────

describe('renderQuiz — handler calls', () => {
  it('calls onAnswer with correct index', () => {
    const state = createQuizState(fixtureModule.quiz);
    let calledWith = null;
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { 
        onAnswer: (idx) => { calledWith = idx; }, 
        onNext: () => {}, 
        onFinish: () => {}, 
        onRetry: () => {}, 
        onNextModule: () => {}, 
        onBackToModule: () => {} 
      }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const container = document.createElement('div');
    container.appendChild(el);
    
    const buttons = Array.from(container.querySelectorAll('button'));
    const secondOption = buttons.find(b => b.textContent.includes('Network Access Token'));
    
    secondOption.click();
    expect(calledWith).toBe(1);
  });
});

// ─── Header Structure ─────────────────────────────────────────────────────────

describe('renderQuiz — header structure', () => {
  it('shows h1 with "Quiz: <module title>"', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const h1 = el.querySelector('h1');
    expect(h1.textContent).toContain('Quiz:');
    expect(h1.textContent).toContain('Test Module');
  });

  it('shows "Question N of M" text', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('Question 1 of 3');
  });

  it('shows tier as text', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    expect(el.textContent).toContain('recall');
  });
});

// ─── Term Links ───────────────────────────────────────────────────────────────

describe('renderQuiz — term links', () => {
  it('renders {{term:}} in prompt as button', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = {
      glossary: { nat: { term: 'NAT', moduleId: 'm2' } },
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const termBtn = el.querySelector('button.term-link');
    expect(termBtn).toBeTruthy();
    expect(termBtn.textContent).toBe('NAT');
  });

  it('calls onOpenModule when term button in prompt is clicked', () => {
    const state = createQuizState(fixtureModule.quiz);
    let calledWith = null;
    const ctx = {
      glossary: { nat: { term: 'NAT', moduleId: 'm2' } },
      showSummary: false,
      handlers: { 
        onAnswer: () => {}, 
        onNext: () => {}, 
        onFinish: () => {}, 
        onRetry: () => {}, 
        onNextModule: () => {}, 
        onBackToModule: () => {},
        onOpenModule: (id) => { calledWith = id; }
      }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const termBtn = el.querySelector('button.term-link');
    termBtn.click();
    
    expect(calledWith).toBe('m2');
  });

  it('calls onOpenModule when term button in note is clicked', () => {
    const moduleWithTermInNote = {
      id: 'm0',
      title: 'Test',
      quiz: [{
        id: 'q1',
        tier: 'recall',
        prompt: 'Question?',
        options: [
          { id: 'a', text: 'Answer', note: 'Read about {{term:nat}} for more.' }
        ],
        correctIndex: 0
      }]
    };
    
    let state = createQuizState(moduleWithTermInNote.quiz);
    state = answer(state, 0, moduleWithTermInNote.quiz);
    
    let calledWith = null;
    const ctx = {
      glossary: { nat: { term: 'NAT', moduleId: 'm2' } },
      showSummary: false,
      handlers: { 
        onAnswer: () => {}, 
        onNext: () => {}, 
        onFinish: () => {}, 
        onRetry: () => {}, 
        onNextModule: () => {}, 
        onBackToModule: () => {},
        onOpenModule: (id) => { calledWith = id; }
      }
    };
    
    const el = renderQuiz(moduleWithTermInNote, state, ctx);
    const termBtns = el.querySelectorAll('button.term-link');
    // Click the term button in the note
    const noteTermBtn = Array.from(termBtns).find(b => b.closest('.option-note'));
    noteTermBtn.click();
    
    expect(calledWith).toBe('m2');
  });
});

// ─── Evidence Field Name ──────────────────────────────────────────────────────

describe('renderQuiz — evidence field validation', () => {
  it('uses evidence.text (not evidence.content)', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz);
    state = next(state, fixtureModule.quiz);
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const pre = el.querySelector('pre.quiz-evidence');
    expect(pre.textContent).toContain('Packet loss: 15%');
  });

  it('does NOT render evidence if only evidence.content is provided', () => {
    const badModule = {
      id: 'm0',
      title: 'Test',
      quiz: [{
        id: 'q1',
        tier: 'reading',
        prompt: 'Question?',
        evidence: { type: 'text', content: 'This should not appear' },
        options: [{ id: 'a', text: 'Answer', note: 'Note' }],
        correctIndex: 0
      }]
    };
    
    const state = createQuizState(badModule.quiz);
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(badModule, state, ctx);
    const pre = el.querySelector('pre.quiz-evidence');
    expect(pre).toBeNull();
  });
});

// ─── Feedback Content ─────────────────────────────────────────────────────────

describe('renderQuiz — feedback contains notes', () => {
  it('feedback contains chosen option note', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz); // Wrong answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(feedback.textContent).toContain('No, that is not what NAT stands for.');
  });

  it('feedback contains correct option note when answer is wrong', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 1, fixtureModule.quiz); // Wrong answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    expect(feedback.textContent).toContain('Correct! NAT translates addresses.');
  });

  it('feedback does NOT contain correct option note when answer is correct', () => {
    let state = createQuizState(fixtureModule.quiz);
    state = answer(state, 0, fixtureModule.quiz); // Correct answer
    
    const ctx = {
      glossary: {},
      showSummary: false,
      handlers: { onAnswer: () => {}, onNext: () => {}, onFinish: () => {}, onRetry: () => {}, onNextModule: () => {}, onBackToModule: () => {}, onOpenModule: () => {} }
    };
    
    const el = renderQuiz(fixtureModule, state, ctx);
    const feedback = el.querySelector('[data-quiz-feedback]');
    // Should have verdict and chosen note
    expect(feedback.textContent).toContain('Correct.');
    expect(feedback.textContent).toContain('Correct! NAT translates addresses.');
    // Should NOT repeat other options' notes
    expect(feedback.textContent).not.toContain('No, that is not what NAT stands for.');
  });
});

// ─── Context Safety ───────────────────────────────────────────────────────────

describe('renderQuiz — context safety', () => {
  it('does not throw when ctx is undefined', () => {
    const state = createQuizState(fixtureModule.quiz);
    
    expect(() => renderQuiz(fixtureModule, state, undefined)).not.toThrow();
  });

  it('does not throw when ctx.handlers is undefined', () => {
    const state = createQuizState(fixtureModule.quiz);
    const ctx = { glossary: {}, showSummary: false };
    
    expect(() => renderQuiz(fixtureModule, state, ctx)).not.toThrow();
  });

  it('renders message when ctx is undefined', () => {
    const state = createQuizState(fixtureModule.quiz);
    
    const el = renderQuiz(fixtureModule, state, undefined);
    expect(el.textContent).toContain('Quiz configuration missing');
  });
});
