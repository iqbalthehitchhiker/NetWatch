/**
 * src/renderers/modules-list.js
 * Renders the module list view.
 */

import { stateOf } from '../modules.js';

/**
 * Render the module list.
 * @param {Array} modules - array of module objects
 * @param {Object} progress - { ok, entries } from loadProgress
 * @param {Object} handlers - { onOpen, onReset }
 * @returns {HTMLElement}
 */
export function renderList(modules, progress, handlers) {
  // Safety: treat undefined progress/handlers as defaults
  if (!progress) progress = { ok: true, entries: {} };
  if (!progress.entries) progress.entries = {};
  if (!handlers) handlers = {};
  
  const container = document.createElement('div');
  container.classList.add('modules-list');
  
  // Header
  const header = document.createElement('header');
  
  const h1 = document.createElement('h1');
  h1.textContent = 'Learn';
  header.appendChild(h1);
  
  // Summary line
  const summary = document.createElement('p');
  const completedCount = modules.filter(m => {
    const entry = progress.entries[m.id];
    return stateOf(entry) === 'completed';
  }).length;
  summary.textContent = `${completedCount} of ${modules.length} completed`;
  header.appendChild(summary);
  
  container.appendChild(header);
  
  // Storage notice
  if (progress.ok === false) {
    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.classList.add('storage-notice');
    notice.textContent = "Progress can't be saved in this browser";
    container.appendChild(notice);
  }
  
  // Module cards
  if (modules.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No modules yet';
    container.appendChild(empty);
  } else {
    for (const module of modules) {
      const card = renderCard(module, progress.entries[module.id], handlers);
      container.appendChild(card);
    }
  }
  
  // Reset progress button
  const resetContainer = document.createElement('div');
  resetContainer.classList.add('reset-container');
  
  const resetBtn = document.createElement('button');
  resetBtn.setAttribute('type', 'button');
  resetBtn.textContent = 'Reset progress';
  resetBtn.addEventListener('click', () => {
    // Replace with confirm UI
    resetContainer.replaceChildren();
    
    const prompt = document.createElement('span');
    prompt.textContent = 'Reset all progress? ';
    resetContainer.appendChild(prompt);
    
    const confirmBtn = document.createElement('button');
    confirmBtn.setAttribute('type', 'button');
    confirmBtn.textContent = 'Confirm';
    confirmBtn.addEventListener('click', () => {
      if (handlers.onReset) handlers.onReset();
    });
    resetContainer.appendChild(confirmBtn);
    
    resetContainer.appendChild(document.createTextNode(' '));
    
    const cancelBtn = document.createElement('button');
    cancelBtn.setAttribute('type', 'button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      // Restore original button
      resetContainer.replaceChildren();
      resetContainer.appendChild(resetBtn);
      resetBtn.focus();
    });
    resetContainer.appendChild(cancelBtn);
    
    confirmBtn.focus();
  });
  
  resetContainer.appendChild(resetBtn);
  container.appendChild(resetContainer);
  
  return container;
}

/**
 * Render a single module card.
 * @param {Object} module
 * @param {Object} entry - progress entry or undefined
 * @param {Object} handlers - { onOpen }
 * @returns {HTMLElement}
 */
function renderCard(module, entry, handlers) {
  const card = document.createElement('article');
  card.setAttribute('role', 'article');
  card.classList.add('module-card');
  
  const title = document.createElement('h2');
  title.textContent = module.title;
  card.appendChild(title);
  
  const summary = document.createElement('p');
  summary.textContent = module.summary;
  card.appendChild(summary);
  
  const duration = document.createElement('p');
  duration.classList.add('duration');
  duration.textContent = `About ${module.estimatedMinutes} min`;
  card.appendChild(duration);
  
  // State badge
  const state = stateOf(entry);
  const badge = renderBadge(state);
  card.appendChild(badge);
  
  // Open button
  const openBtn = document.createElement('button');
  openBtn.setAttribute('type', 'button');
  openBtn.setAttribute('aria-label', `Open ${module.title}`);
  openBtn.textContent = 'Open';
  openBtn.addEventListener('click', () => {
    if (handlers.onOpen) handlers.onOpen(module.id);
  });
  card.appendChild(openBtn);
  
  return card;
}

/**
 * Render a state badge.
 * @param {string} state - 'not-started' | 'in-progress' | 'read' | 'completed'
 * @returns {HTMLElement}
 */
/**
 * Render a progress badge.
 * @param {'not-started' | 'in-progress' | 'completed'} state
 * @returns {HTMLElement}
 */
function renderBadge(state) {
  const badge = document.createElement('div');
  badge.classList.add('module-badge');
  
  const glyph = document.createElement('span');
  glyph.setAttribute('aria-hidden', 'true');
  
  let text = '';
  let glyphChar = '';
  
  switch (state) {
    case 'not-started':
      text = 'Not started';
      glyphChar = '○';
      break;
    case 'in-progress':
      text = 'In progress';
      glyphChar = '◐';
      break;
    case 'completed':
      text = 'Completed';
      glyphChar = '●';
      break;
  }
  
  glyph.textContent = glyphChar;
  badge.appendChild(glyph);
  
  badge.appendChild(document.createTextNode(' '));
  
  const label = document.createElement('span');
  label.textContent = text;
  badge.appendChild(label);
  
  return badge;
}
