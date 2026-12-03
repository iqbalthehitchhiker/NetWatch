/**
 * tests/modules-render.test.js
 *
 * Tests the block renderer from src/renderers/modules.js (Task 3.1 + 3.5).
 * Property 9: content with <script> or inline handlers renders as literal text.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let renderBlock;
let document;

beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  document = dom.window.document;
  
  const mod = await import('../src/renderers/modules.js');
  renderBlock = mod.renderBlock;
});

// ─── Block Type: Heading ──────────────────────────────────────────────────────

describe('renderBlock — heading', () => {
  it('renders h2 by default', () => {
    const block = { type: 'h', text: 'Test Heading' };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('H2');
    expect(el.textContent).toBe('Test Heading');
  });

  it('renders h3 when level is 3', () => {
    const block = { type: 'h', text: 'Sub Heading', level: 3 };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('H3');
    expect(el.textContent).toBe('Sub Heading');
  });
});

// ─── Block Type: Paragraph ────────────────────────────────────────────────────

describe('renderBlock — paragraph', () => {
  it('renders a p element', () => {
    const block = { type: 'p', text: 'This is a paragraph.' };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('P');
    expect(el.textContent).toBe('This is a paragraph.');
  });

  it('replaces {{term:id}} with a button', () => {
    const block = { type: 'p', text: 'Learn about {{term:nat}} here.' };
    const ctx = { 
      glossary: { 
        nat: { term: 'NAT', moduleId: 'm2-vocab' } 
      } 
    };
    
    const el = renderBlock(block, ctx);
    expect(el.tagName).toBe('P');
    
    const btn = el.querySelector('button.term-link');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('type')).toBe('button');
    expect(btn.textContent).toBe('NAT');
  });

  it('replaces {{term:hyphenated-id}} with a button', () => {
    const block = { type: 'p', text: 'Read about {{term:tcp-ip}} protocol.' };
    const ctx = { 
      glossary: { 
        'tcp-ip': { term: 'TCP/IP', moduleId: 'm1-basics' } 
      } 
    };
    
    const el = renderBlock(block, ctx);
    const btn = el.querySelector('button.term-link');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toBe('TCP/IP');
  });

  it('renders unknown term reference as plain text', () => {
    const block = { type: 'p', text: 'Learn about {{term:unknown}} here.' };
    const ctx = { glossary: {} };
    
    const el = renderBlock(block, ctx);
    expect(el.textContent).toBe('Learn about {{term:unknown}} here.');
    expect(el.querySelector('button')).toBeNull();
  });

  it('handles multiple term references', () => {
    const block = { type: 'p', text: 'Both {{term:nat}} and {{term:dhcp}} are protocols.' };
    const ctx = {
      glossary: {
        nat: { term: 'NAT', moduleId: 'm2-vocab' },
        dhcp: { term: 'DHCP', moduleId: 'm2-vocab' }
      }
    };
    
    const el = renderBlock(block, ctx);
    const btns = el.querySelectorAll('button.term-link');
    expect(btns.length).toBe(2);
    expect(btns[0].textContent).toBe('NAT');
    expect(btns[1].textContent).toBe('DHCP');
  });

  it('calls onOpenModule when term button is clicked', () => {
    const block = { type: 'p', text: 'Learn about {{term:nat}} here.' };
    let calledWith = null;
    
    const ctx = { 
      glossary: { 
        nat: { term: 'NAT', moduleId: 'm2-vocab' } 
      },
      onOpenModule: (moduleId) => { calledWith = moduleId; }
    };
    
    const el = renderBlock(block, ctx);
    const btn = el.querySelector('button.term-link');
    
    btn.click();
    expect(calledWith).toBe('m2-vocab');
  });
});

// ─── Block Type: List ─────────────────────────────────────────────────────────

describe('renderBlock — list', () => {
  it('renders unordered list by default', () => {
    const block = { type: 'list', items: ['First', 'Second', 'Third'] };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('UL');
    const lis = el.querySelectorAll('li');
    expect(lis.length).toBe(3);
    expect(lis[0].textContent).toBe('First');
    expect(lis[1].textContent).toBe('Second');
    expect(lis[2].textContent).toBe('Third');
  });

  it('renders ordered list when ordered is true', () => {
    const block = { type: 'list', ordered: true, items: ['Step 1', 'Step 2'] };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('OL');
    const lis = el.querySelectorAll('li');
    expect(lis.length).toBe(2);
  });

  it('renders term in list item', () => {
    const block = { type: 'list', items: ['Check {{term:nat}} configuration', 'Other step'] };
    const ctx = { 
      glossary: { 
        nat: { term: 'NAT', moduleId: 'm2-vocab' } 
      } 
    };
    
    const el = renderBlock(block, ctx);
    const lis = el.querySelectorAll('li');
    const btn = lis[0].querySelector('button.term-link');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toBe('NAT');
  });
});

// ─── Block Type: Callout ──────────────────────────────────────────────────────

describe('renderBlock — callout', () => {
  it('renders a callout element with visible label', () => {
    const block = { type: 'callout', text: 'Important note here.' };
    const el = renderBlock(block, {});
    
    expect(el.classList.contains('callout')).toBe(true);
    
    const label = el.querySelector('.callout-label');
    expect(label).toBeTruthy();
    expect(label.textContent).toBe('Note');
    
    expect(el.textContent).toContain('Note');
    expect(el.textContent).toContain('Important note here.');
  });

  it('renders term in callout', () => {
    const block = { type: 'callout', text: 'Remember {{term:nat}} settings.' };
    const ctx = { 
      glossary: { 
        nat: { term: 'NAT', moduleId: 'm2-vocab' } 
      } 
    };
    
    const el = renderBlock(block, ctx);
    const btn = el.querySelector('button.term-link');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toBe('NAT');
  });
});

// ─── Block Type: Figure ───────────────────────────────────────────────────────

describe('renderBlock — figure', () => {
  it('renders figure with img and caption', () => {
    const block = {
      type: 'figure',
      src: '/test.png',
      alt: 'Test image',
      caption: 'This is a caption.'
    };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('FIGURE');
    
    const img = el.querySelector('img');
    expect(img.getAttribute('src')).toBe('/test.png');
    expect(img.getAttribute('alt')).toBe('Test image');
    
    const caption = el.querySelector('figcaption');
    expect(caption.textContent).toContain('This is a caption.');
  });

  it('includes credit line for third-party figure', () => {
    const block = {
      type: 'figure',
      src: '/test.png',
      alt: 'Test image',
      caption: 'Dashboard view.',
      credit: {
        tool: 'Grafana',
        version: '10.0',
        url: 'https://grafana.com',
        capturedOn: '2024-01-15'
      }
    };
    const el = renderBlock(block, {});
    
    const caption = el.querySelector('figcaption');
    expect(caption.textContent).toContain('Grafana');
    expect(caption.textContent).toContain('10.0');
    
    const link = caption.querySelector('a');
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('https://grafana.com');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.textContent).toBe('Source');
    expect(link.getAttribute('aria-label')).toBe('Source for Grafana');
  });

  it('does not render link for javascript: URL', () => {
    const block = {
      type: 'figure',
      src: '/test.png',
      alt: 'Test image',
      caption: 'Dashboard view.',
      credit: {
        tool: 'Grafana',
        version: '10.0',
        url: 'javascript:alert(1)'
      }
    };
    const el = renderBlock(block, {});
    
    const caption = el.querySelector('figcaption');
    expect(caption.textContent).toContain('Grafana');
    expect(caption.textContent).toContain('10.0');
    
    const link = caption.querySelector('a');
    expect(link).toBeNull();
  });

  it('shows alt text and caption on image error', () => {
    const block = {
      type: 'figure',
      src: '/nonexistent.png',
      alt: 'Missing image',
      caption: 'Caption text.'
    };
    const el = renderBlock(block, {});
    
    const img = el.querySelector('img');
    
    // Simulate error event
    const errorEvent = new document.defaultView.Event('error');
    img.dispatchEvent(errorEvent);
    
    // After error, alt and caption should be visible
    expect(el.textContent).toContain('Missing image');
    expect(el.textContent).toContain('Caption text.');
  });
});

// ─── Property 9: XSS Prevention ───────────────────────────────────────────────

describe('renderBlock — XSS prevention (Property 9)', () => {
  it('renders <script> tag as literal text in paragraph', () => {
    const block = { type: 'p', text: 'Text with <script>alert("xss")</script> inside.' };
    const el = renderBlock(block, {});
    
    expect(el.textContent).toContain('<script>');
    expect(el.textContent).toContain('</script>');
    expect(el.querySelector('script')).toBeNull();
  });

  it('renders inline handler as literal text', () => {
    const block = { type: 'p', text: 'Click <img onerror="alert(1)" src=x> here.' };
    const el = renderBlock(block, {});
    
    expect(el.textContent).toContain('onerror');
    const imgs = el.querySelectorAll('img');
    expect(imgs.length).toBe(0);
  });

  it('no element in output has inline handler attribute', () => {
    const blocks = [
      { type: 'h', text: '<span onclick="bad()">Heading</span>' },
      { type: 'p', text: 'Text with <a href="#" onclick="bad()">link</a>.' },
      { type: 'list', items: ['<li onmouseover="bad()">Item</li>'] },
      { type: 'callout', text: '<div onload="bad()">Callout</div>' }
    ];
    
    for (const block of blocks) {
      const el = renderBlock(block, {});
      const container = document.createElement('div');
      container.appendChild(el);
      
      const allEls = container.querySelectorAll('*');
      for (const child of allEls) {
        const attrs = child.attributes;
        for (let i = 0; i < attrs.length; i++) {
          const name = attrs[i].name;
          expect(name.startsWith('on')).toBe(false);
        }
      }
    }
  });

  it('renders <script> in list item as literal text', () => {
    const block = { type: 'list', items: ['Safe item', '<script>bad()</script>'] };
    const el = renderBlock(block, {});
    
    const lis = el.querySelectorAll('li');
    expect(lis[1].textContent).toContain('<script>');
    expect(el.querySelector('script')).toBeNull();
  });

  it('renders <script> in heading as literal text', () => {
    const block = { type: 'h', text: 'Title <script>alert("xss")</script> here' };
    const el = renderBlock(block, {});
    
    expect(el.textContent).toContain('<script>');
    expect(el.querySelector('script')).toBeNull();
  });
});

// ─── Edge Cases ───────────────────────────────────────────────────────────────

describe('renderBlock — edge cases', () => {
  it('unknown block type returns null', () => {
    const block = { type: 'unknown', data: 'whatever' };
    const el = renderBlock(block, {});
    
    expect(el).toBeNull();
  });

  it('unknown block type does not throw', () => {
    expect(() => {
      renderBlock({ type: 'invalid' }, {});
    }).not.toThrow();
  });

  it('null block returns null', () => {
    const el = renderBlock(null, {});
    expect(el).toBeNull();
  });

  it('undefined block returns null', () => {
    const el = renderBlock(undefined, {});
    expect(el).toBeNull();
  });

  it('non-object block returns null', () => {
    expect(renderBlock('string', {})).toBeNull();
    expect(renderBlock(123, {})).toBeNull();
    expect(renderBlock([], {})).toBeNull();
  });

  it('handles missing ctx gracefully', () => {
    const block = { type: 'p', text: 'Test {{term:nat}} text.' };
    expect(() => renderBlock(block)).not.toThrow();
    
    const el = renderBlock(block);
    expect(el.textContent).toContain('{{term:nat}}');
  });

  it('handles empty text gracefully', () => {
    const blocks = [
      { type: 'h', text: '' },
      { type: 'p', text: '' },
      { type: 'callout', text: '' }
    ];
    
    for (const block of blocks) {
      const el = renderBlock(block, {});
      expect(el).toBeNull();
    }
  });

  it('handles missing text gracefully', () => {
    const blocks = [
      { type: 'h' },
      { type: 'p' },
      { type: 'callout' }
    ];
    
    for (const block of blocks) {
      const el = renderBlock(block, {});
      expect(el).toBeNull();
    }
  });

  it('handles empty list', () => {
    const block = { type: 'list', items: [] };
    const el = renderBlock(block, {});
    
    expect(el.tagName).toBe('UL');
    expect(el.querySelectorAll('li').length).toBe(0);
  });

  it('handles missing items array', () => {
    const block = { type: 'list' };
    const el = renderBlock(block, {});
    
    expect(el).toBeNull();
  });
});
