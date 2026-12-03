/**
 * tests/modules-viewer.test.js
 *
 * Tests for renderViewer from src/renderers/modules-viewer.js.
 * Verifies single h1, prev/next disabled at ends, toggle aria-pressed, unknown skill skip, XSS prevention.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let renderViewer;
let document;

beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  document = dom.window.document;
  
  const mod = await import('../src/renderers/modules-viewer.js');
  renderViewer = mod.renderViewer;
});

// ─── Single h1 ────────────────────────────────────────────────────────────────

describe('renderViewer — heading structure', () => {
  it('has exactly one h1 element', () => {
    const module = {
      id: 'm0',
      title: 'Test Module',
      estimatedMinutes: 5,
      goal: 'Learn things',
      sections: [],
      takeaways: ['Takeaway 1'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const h1s = el.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0].textContent).toBe('Test Module');
  });

  it('h1 is the module title', () => {
    const module = {
      id: 'm0',
      title: 'Network Basics',
      estimatedMinutes: 10,
      goal: 'Understand networks',
      sections: [{ type: 'h', text: 'Section Heading' }],
      takeaways: ['Point 1'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const h1 = el.querySelector('h1');
    expect(h1.textContent).toBe('Network Basics');
    
    // Section heading should be h2, not h1
    const sectionHeading = Array.from(el.querySelectorAll('h2, h3')).find(h => h.textContent === 'Section Heading');
    expect(sectionHeading).toBeTruthy();
  });
});

// ─── Prev/Next Navigation ─────────────────────────────────────────────────────

describe('renderViewer — prev/next navigation', () => {
  it('Previous is disabled on first module', () => {
    const modules = [
      { id: 'm0', title: 'First', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['A'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm1', title: 'Second', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['B'], prepares: { skills: [], lessons: [] }, quiz: [] },
    ];
    const ctx = {
      glossary: {},
      modules,
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(modules[0], ctx);
    const prevBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Previous');
    expect(prevBtn).toBeTruthy();
    expect(prevBtn.disabled).toBe(true);
  });

  it('Next is disabled on last module', () => {
    const modules = [
      { id: 'm0', title: 'First', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['A'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm1', title: 'Second', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['B'], prepares: { skills: [], lessons: [] }, quiz: [] },
    ];
    const ctx = {
      glossary: {},
      modules,
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(modules[1], ctx);
    const nextBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Next');
    expect(nextBtn).toBeTruthy();
    expect(nextBtn.disabled).toBe(true);
  });

  it('Previous and Next are enabled in middle', () => {
    const modules = [
      { id: 'm0', title: 'First', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['A'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm1', title: 'Second', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['B'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm2', title: 'Third', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['C'], prepares: { skills: [], lessons: [] }, quiz: [] },
    ];
    const ctx = {
      glossary: {},
      modules,
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(modules[1], ctx);
    const prevBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Previous');
    const nextBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Next');
    
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(false);
  });

  it('calls onPrev when Previous clicked', () => {
    const modules = [
      { id: 'm0', title: 'First', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['A'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm1', title: 'Second', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['B'], prepares: { skills: [], lessons: [] }, quiz: [] },
    ];
    let called = false;
    const ctx = {
      glossary: {},
      modules,
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => { called = true; },
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(modules[1], ctx);
    const prevBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Previous');
    prevBtn.click();
    
    expect(called).toBe(true);
  });

  it('calls onNext when Next clicked', () => {
    const modules = [
      { id: 'm0', title: 'First', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['A'], prepares: { skills: [], lessons: [] }, quiz: [] },
      { id: 'm1', title: 'Second', estimatedMinutes: 5, goal: 'Goal', sections: [], takeaways: ['B'], prepares: { skills: [], lessons: [] }, quiz: [] },
    ];
    let called = false;
    const ctx = {
      glossary: {},
      modules,
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => { called = true; },
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(modules[0], ctx);
    const nextBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Next');
    nextBtn.click();
    
    expect(called).toBe(true);
  });
});

// ─── Mark as Read Toggle ──────────────────────────────────────────────────────

describe('renderViewer — mark as read toggle', () => {
  it('toggle button has aria-pressed="false" when not read', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: { openedAt: '2024-01-01' },  // in-progress
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const toggleBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Mark as read'));
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
  });

  it('toggle button has aria-pressed="true" when read', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: { readAt: '2024-01-01' },  // read
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const toggleBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Mark as read'));
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('toggle button has aria-pressed="true" when completed', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: { readAt: '2024-01-01', quizAt: '2024-01-02' },  // completed
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const toggleBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Mark as read'));
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('calls onToggleRead(true) when clicked from not-read state', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    let calledWith = null;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,  // not-started
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: (val) => { calledWith = val; },
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const toggleBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Mark as read'));
    toggleBtn.click();
    
    expect(calledWith).toBe(true);
  });

  it('calls onToggleRead(false) when clicked from read state', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    let calledWith = null;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: { readAt: '2024-01-01' },  // read
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: (val) => { calledWith = val; },
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const toggleBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Mark as read'));
    toggleBtn.click();
    
    expect(calledWith).toBe(false);
  });
});

// ─── Prepare Links ────────────────────────────────────────────────────────────

describe('renderViewer — prepare links', () => {
  it('shows skill button when skill id is known', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: ['read_topology'], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [{ id: 'read_topology', title: 'Read Topology' }],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    expect(el.textContent).toContain('Prepare for');
    expect(el.textContent).toContain('Read Topology');
  });

  it('shows lesson button when lesson id is known', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: ['ddos_edge'] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [{ id: 'ddos_edge', title: 'DDoS at the Edge' }],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    expect(el.textContent).toContain('Prepare for');
    expect(el.textContent).toContain('DDoS at the Edge');
  });

  it('skips unknown skill id silently', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: ['unknown_skill'], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    expect(() => renderViewer(module, ctx)).not.toThrow();
    
    const el = renderViewer(module, ctx);
    expect(el.textContent).not.toContain('unknown_skill');
  });

  it('hides "Prepare for" heading when no known skills/lessons', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: ['unknown'], lessons: ['unknown2'] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    expect(el.textContent).not.toContain('Prepare for');
  });

  it('calls onOpenSkill when skill button clicked', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: ['read_topology'], lessons: [] },
      quiz: []
    };
    let calledWith = null;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [{ id: 'read_topology', title: 'Read Topology' }],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: (id) => { calledWith = id; },
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'Read Topology');
    btn.click();
    
    expect(calledWith).toBe('read_topology');
  });

  it('calls onOpenLesson when lesson button clicked', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: ['ddos_edge'] },
      quiz: []
    };
    let calledWith = null;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [{ id: 'ddos_edge', title: 'DDoS at the Edge' }],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: (id) => { calledWith = id; }
      }
    };
    
    const el = renderViewer(module, ctx);
    const btn = Array.from(el.querySelectorAll('button')).find(b => b.textContent === 'DDoS at the Edge');
    btn.click();
    
    expect(calledWith).toBe('ddos_edge');
  });
});

// ─── XSS Prevention ───────────────────────────────────────────────────────────

describe('renderViewer — XSS prevention', () => {
  it('renders <script> in title as literal text', () => {
    const module = {
      id: 'm0',
      title: '<script>alert("xss")</script>Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    expect(el.textContent).toContain('<script>');
    expect(el.querySelector('script')).toBeNull();
  });

  it('no inline event handlers in output', () => {
    const module = {
      id: 'm0',
      title: 'Test <img onerror=alert(1)>',
      estimatedMinutes: 5,
      goal: 'Goal <div onclick="bad()">',
      sections: [{ type: 'p', text: 'Text <a href="#" onload="bad()">link</a>' }],
      takeaways: ['<span onmouseover="bad()">Item</span>'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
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

// ─── Other Buttons ────────────────────────────────────────────────────────────

describe('renderViewer — other buttons', () => {
  it('has Back button that calls onBack', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    let called = false;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => { called = true; },
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => {},
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const backBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Back'));
    backBtn.click();
    
    expect(called).toBe(true);
  });

  it('has Take the quiz button that calls onOpenQuiz', () => {
    const module = {
      id: 'm0',
      title: 'Test',
      estimatedMinutes: 5,
      goal: 'Goal',
      sections: [],
      takeaways: ['A'],
      prepares: { skills: [], lessons: [] },
      quiz: []
    };
    let called = false;
    const ctx = {
      glossary: {},
      modules: [module],
      entry: undefined,
      skills: [],
      lessons: [],
      handlers: {
        onBack: () => {},
        onPrev: () => {},
        onNext: () => {},
        onToggleRead: () => {},
        onOpenQuiz: () => { called = true; },
        onOpenModule: () => {},
        onOpenSkill: () => {},
        onOpenLesson: () => {}
      }
    };
    
    const el = renderViewer(module, ctx);
    const quizBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent.includes('Take the quiz'));
    quizBtn.click();
    
    expect(called).toBe(true);
  });
});
