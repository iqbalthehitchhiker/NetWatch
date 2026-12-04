/**
 * @vitest-environment jsdom
 */
/**
 * tests/modules-links.test.js
 * Tests for renderModuleLinks from src/renderers/modules-links.js
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { JSDOM } from 'jsdom';

let renderModuleLinks;
let document;

beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  document = dom.window.document;
  
  const mod = await import('../src/renderers/modules-links.js');
  renderModuleLinks = mod.renderModuleLinks;
});

describe('renderModuleLinks', () => {
  it('returns null for empty list', () => {
    const result = renderModuleLinks([], { returnTo: 'skills', label: 'Prepare with' });
    expect(result).toBeNull();
  });

  it('returns div.card-modules with label and buttons', () => {
    const mods = [
      { id: 'm1', title: 'First Module' },
      { id: 'm2', title: 'Second Module' }
    ];
    
    const el = renderModuleLinks(mods, { returnTo: 'skills', label: 'Prepare with' });
    
    expect(el.tagName).toBe('DIV');
    expect(el.classList.contains('card-modules')).toBe(true);
    
    const label = el.querySelector('.card-modules-label');
    expect(label).toBeTruthy();
    expect(label.tagName).toBe('SPAN');
    expect(label.textContent).toBe('Prepare with');
  });

  it('creates one button per module with correct attributes', () => {
    const mods = [
      { id: 'm1', title: 'First Module' },
      { id: 'm2', title: 'Second Module' }
    ];
    
    const el = renderModuleLinks(mods, { returnTo: 'lessons', label: 'Recommended modules' });
    
    const buttons = el.querySelectorAll('.module-link');
    expect(buttons.length).toBe(2);
    
    expect(buttons[0].getAttribute('type')).toBe('button');
    expect(buttons[0].getAttribute('data-module-id')).toBe('m1');
    expect(buttons[0].getAttribute('data-return')).toBe('lessons');
    expect(buttons[0].textContent).toBe('First Module');
    
    expect(buttons[1].getAttribute('data-module-id')).toBe('m2');
    expect(buttons[1].textContent).toBe('Second Module');
  });

  it('renders XSS in title as literal text', () => {
    const mods = [
      { id: 'm1', title: '<img src=x onerror=alert(1)>' }
    ];
    
    const el = renderModuleLinks(mods, { returnTo: 'skills', label: 'Test' });
    
    const button = el.querySelector('.module-link');
    expect(button.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(el.querySelector('img')).toBeNull();
  });
});
