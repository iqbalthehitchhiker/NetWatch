/**
 * tests/modules-list.test.js
 *
 * Tests for renderList from src/renderers/modules-list.js.
 * Verifies card count, state badges, completion summary, two-step reset, storage notice, empty list.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let renderList;
let document;

beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  document = dom.window.document;
  
  const mod = await import('../src/renderers/modules-list.js');
  renderList = mod.renderList;
});

// ─── Card Rendering ───────────────────────────────────────────────────────────

describe('renderList — card rendering', () => {
  it('renders correct number of cards', () => {
    const modules = [
      { id: 'm0', title: 'Module 0', summary: 'First', estimatedMinutes: 5 },
      { id: 'm1', title: 'Module 1', summary: 'Second', estimatedMinutes: 7 },
      { id: 'm2', title: 'Module 2', summary: 'Third', estimatedMinutes: 10 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const cards = el.querySelectorAll('[role="article"]');
    expect(cards.length).toBe(3);
  });

  it('each card has title, summary, duration, and Open button', () => {
    const modules = [
      { id: 'm0', title: 'First Module', summary: 'Summary here', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const card = el.querySelector('[role="article"]');
    
    expect(card.textContent).toContain('First Module');
    expect(card.textContent).toContain('Summary here');
    expect(card.textContent).toContain('About 5 min');
    
    const btn = card.querySelector('button');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toContain('Open');
  });
});

// ─── State Badges ─────────────────────────────────────────────────────────────

describe('renderList — state badges', () => {
  it('shows "Not started" badge and glyph for new module', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('Not started');
    
    const badge = el.querySelector('.module-badge');
    expect(badge).toBeTruthy();
  });

  it('shows "In progress" badge for opened module', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: { m0: { openedAt: '2024-01-01T00:00:00.000Z' } } };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('In progress');
  });

  it('shows "Read" badge for read module', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { 
      ok: true, 
      entries: { 
        m0: { 
          openedAt: '2024-01-01T00:00:00.000Z',
          readAt: '2024-01-02T00:00:00.000Z'
        } 
      } 
    };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('Read');
  });

  it('shows "Completed" badge for read + quiz done', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { 
      ok: true, 
      entries: { 
        m0: { 
          openedAt: '2024-01-01T00:00:00.000Z',
          readAt: '2024-01-02T00:00:00.000Z',
          quizAt: '2024-01-03T00:00:00.000Z',
          bestCorrect: 3,
          total: 5
        } 
      } 
    };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('Completed');
  });

  it('badge has aria-hidden glyph', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const glyph = el.querySelector('[aria-hidden="true"]');
    expect(glyph).toBeTruthy();
  });
});

// ─── Completion Summary ───────────────────────────────────────────────────────

describe('renderList — completion summary', () => {
  it('shows "0 of N completed" when nothing done', () => {
    const modules = [
      { id: 'm0', title: 'First', summary: 'First', estimatedMinutes: 5 },
      { id: 'm1', title: 'Second', summary: 'Second', estimatedMinutes: 5 },
      { id: 'm2', title: 'Third', summary: 'Third', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('0 of 3 completed');
  });

  it('shows "1 of 3 completed" when one is completed', () => {
    const modules = [
      { id: 'm0', title: 'First', summary: 'First', estimatedMinutes: 5 },
      { id: 'm1', title: 'Second', summary: 'Second', estimatedMinutes: 5 },
      { id: 'm2', title: 'Third', summary: 'Third', estimatedMinutes: 5 },
    ];
    const progress = { 
      ok: true, 
      entries: { 
        m1: { 
          openedAt: '2024-01-01',
          readAt: '2024-01-02',
          quizAt: '2024-01-03'
        } 
      } 
    };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('1 of 3 completed');
  });

  it('shows "3 of 3 completed" when all done', () => {
    const modules = [
      { id: 'm0', title: 'First', summary: 'First', estimatedMinutes: 5 },
      { id: 'm1', title: 'Second', summary: 'Second', estimatedMinutes: 5 },
      { id: 'm2', title: 'Third', summary: 'Third', estimatedMinutes: 5 },
    ];
    const progress = { 
      ok: true, 
      entries: { 
        m0: { readAt: '2024-01-01', quizAt: '2024-01-01' },
        m1: { readAt: '2024-01-01', quizAt: '2024-01-01' },
        m2: { readAt: '2024-01-01', quizAt: '2024-01-01' },
      } 
    };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('3 of 3 completed');
  });

  it('only counts "completed" state, not "read" or "in-progress"', () => {
    const modules = [
      { id: 'm0', title: 'A', summary: 'A', estimatedMinutes: 5 },
      { id: 'm1', title: 'B', summary: 'B', estimatedMinutes: 5 },
      { id: 'm2', title: 'C', summary: 'C', estimatedMinutes: 5 },
    ];
    const progress = { 
      ok: true, 
      entries: { 
        m0: { openedAt: '2024-01-01' },  // in-progress
        m1: { readAt: '2024-01-01' },    // read
        m2: { readAt: '2024-01-01', quizAt: '2024-01-01' }, // completed
      } 
    };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('1 of 3 completed');
  });
});

// ─── Two-Step Reset ───────────────────────────────────────────────────────────

describe('renderList — two-step reset', () => {
  it('shows "Reset progress" button initially', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Reset progress'));
    expect(resetBtn).toBeTruthy();
  });

  it('first click swaps to Confirm and Cancel buttons', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Reset progress'));
    
    resetBtn.click();
    
    expect(el.textContent).toContain('Reset all progress?');
    expect(el.textContent).toContain('Confirm');
    expect(el.textContent).toContain('Cancel');
  });

  it('Cancel button restores original Reset progress button', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Reset progress'));
    
    resetBtn.click();
    
    const cancelBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Cancel');
    cancelBtn.click();
    
    expect(el.textContent).toContain('Reset progress');
    expect(el.textContent).not.toContain('Confirm');
  });

  it('Cancel does NOT call onReset', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    let called = false;
    const handlers = { onOpen: () => {}, onReset: () => { called = true; } };
    
    const el = renderList(modules, progress, handlers);
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Reset progress'));
    
    resetBtn.click();
    
    const cancelBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Cancel');
    cancelBtn.click();
    
    expect(called).toBe(false);
  });

  it('Confirm calls onReset once', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    let callCount = 0;
    const handlers = { onOpen: () => {}, onReset: () => { callCount++; } };
    
    const el = renderList(modules, progress, handlers);
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Reset progress'));
    
    resetBtn.click();
    
    const confirmBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Confirm');
    confirmBtn.click();
    
    expect(callCount).toBe(1);
  });
});

// ─── Storage Notice ───────────────────────────────────────────────────────────

describe('renderList — storage notice', () => {
  it('shows notice when progress.ok is false', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: false, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain("Progress can't be saved in this browser");
    
    const notice = el.querySelector('[role="status"]');
    expect(notice).toBeTruthy();
  });

  it('does NOT show notice when progress.ok is true', () => {
    const modules = [{ id: 'm0', title: 'Test', summary: 'Test', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).not.toContain("Progress can't be saved");
  });
});

// ─── Empty List ───────────────────────────────────────────────────────────────

describe('renderList — empty list', () => {
  it('shows "No modules yet" for empty array', () => {
    const modules = [];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('No modules yet');
  });

  it('does not throw on empty array', () => {
    const modules = [];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    expect(() => renderList(modules, progress, handlers)).not.toThrow();
  });
});

// ─── Event Handlers ───────────────────────────────────────────────────────────

describe('renderList — event handlers', () => {
  it('calls onOpen with module id when Open button clicked', () => {
    const modules = [
      { id: 'm0', title: 'First', summary: 'First', estimatedMinutes: 5 },
      { id: 'm1', title: 'Second', summary: 'Second', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    let calledWith = null;
    const handlers = { onOpen: (id) => { calledWith = id; }, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const cards = el.querySelectorAll('[role="article"]');
    const secondBtn = cards[1].querySelector('button');
    
    secondBtn.click();
    expect(calledWith).toBe('m1');
  });
});

// ─── XSS Prevention ───────────────────────────────────────────────────────────

describe('renderList — XSS prevention', () => {
  it('renders <script> in title as literal text', () => {
    const modules = [
      { id: 'm0', title: '<script>alert("xss")</script>Module', summary: 'Test', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('<script>');
    expect(el.querySelector('script')).toBeNull();
  });

  it('no inline event handlers in output', () => {
    const modules = [
      { id: 'm0', title: 'Test <img onerror=alert(1)>', summary: 'Test', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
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


// ─── Aria Labels and Focus Management ─────────────────────────────────────────

describe('renderList — aria labels and focus management', () => {
  it('Open button has aria-label with module title', () => {
    const modules = [
      { id: 'm0', title: 'Network Basics', summary: 'Summary', estimatedMinutes: 5 },
    ];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    const openBtn = el.querySelector('button[aria-label]');
    expect(openBtn).toBeTruthy();
    expect(openBtn.getAttribute('aria-label')).toBe('Open Network Basics');
  });

  it('focus moves to Confirm after Reset click', () => {
    const modules = [{ id: 'm0', title: 'Module', summary: 'S', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    document.body.appendChild(el);
    
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Reset progress');
    resetBtn.click();
    
    const confirmBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Confirm');
    expect(document.activeElement).toBe(confirmBtn);
    
    document.body.removeChild(el);
  });

  it('focus returns to Reset after Cancel', () => {
    const modules = [{ id: 'm0', title: 'Module', summary: 'S', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    const el = renderList(modules, progress, handlers);
    document.body.appendChild(el);
    
    const resetBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Reset progress');
    resetBtn.click();
    
    const cancelBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Cancel');
    cancelBtn.click();
    
    const restoredBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Reset progress');
    expect(document.activeElement).toBe(restoredBtn);
    
    document.body.removeChild(el);
  });
});

// ─── Safety Checks ────────────────────────────────────────────────────────────

describe('renderList — safety checks', () => {
  it('does not throw when progress is undefined', () => {
    const modules = [{ id: 'm0', title: 'Module', summary: 'S', estimatedMinutes: 5 }];
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    expect(() => renderList(modules, undefined, handlers)).not.toThrow();
    const el = renderList(modules, undefined, handlers);
    expect(el.textContent).toContain('0 of 1 completed');
  });

  it('does not throw when progress.entries is undefined', () => {
    const modules = [{ id: 'm0', title: 'Module', summary: 'S', estimatedMinutes: 5 }];
    const progress = { ok: true };
    const handlers = { onOpen: () => {}, onReset: () => {} };
    
    expect(() => renderList(modules, progress, handlers)).not.toThrow();
    const el = renderList(modules, progress, handlers);
    expect(el.textContent).toContain('0 of 1 completed');
  });

  it('does not throw when handlers is undefined', () => {
    const modules = [{ id: 'm0', title: 'Module', summary: 'S', estimatedMinutes: 5 }];
    const progress = { ok: true, entries: {} };
    
    expect(() => renderList(modules, progress, undefined)).not.toThrow();
    const el = renderList(modules, progress, undefined);
    expect(el.querySelectorAll('button').length).toBeGreaterThan(0);
  });
});
