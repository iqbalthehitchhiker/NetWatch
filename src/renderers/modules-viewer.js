/**
 * src/renderers/modules-viewer.js
 * Renders the module viewer.
 */

import { stateOf } from '../modules.js';
import { renderBlock, renderInline } from './modules.js';

/**
 * Render the module viewer.
 * @param {Object} module - the module to view
 * @param {Object} ctx - context { glossary, modules, entry, skills, lessons, handlers }
 * @returns {HTMLElement}
 */
export function renderViewer(module, ctx) {
  const article = document.createElement('article');
  article.classList.add('module-viewer');
  
  // Top navigation
  const topNav = renderTopNav(module, ctx);
  article.appendChild(topNav);
  
  // Title (the ONE h1)
  const h1 = document.createElement('h1');
  h1.textContent = module.title;
  article.appendChild(h1);
  
  // Duration and goal
  const meta = document.createElement('p');
  meta.classList.add('module-meta');
  meta.textContent = `About ${module.estimatedMinutes} min`;
  article.appendChild(meta);
  
  const goal = document.createElement('p');
  goal.classList.add('learning-goal');
  goal.textContent = module.goal;
  article.appendChild(goal);
  
  // Content sections
  for (const block of module.sections) {
    const el = renderBlock(block, {
      glossary: ctx.glossary,
      onOpenModule: ctx.handlers?.onOpenModule
    });
    if (el) {
      article.appendChild(el);
    }
  }
  
  // Key takeaways
  const takeawaysHeading = document.createElement('h2');
  takeawaysHeading.textContent = 'Key takeaways';
  article.appendChild(takeawaysHeading);
  
  const takeawaysList = document.createElement('ul');
  for (const item of module.takeaways) {
    const li = document.createElement('li');
    const rendered = renderInline(item, {
      glossary: ctx.glossary,
      onOpenModule: ctx.handlers?.onOpenModule
    });
    li.appendChild(rendered);
    takeawaysList.appendChild(li);
  }
  article.appendChild(takeawaysList);
  
  // Mark as read toggle
  const toggleBtn = renderToggleReadButton(ctx.entry, ctx.handlers?.onToggleRead);
  article.appendChild(toggleBtn);
  
  // Prepare for section
  const prepareSection = renderPrepareSection(module.prepares, ctx);
  if (prepareSection) {
    article.appendChild(prepareSection);
  }
  
  // Take the quiz button
  const quizBtn = document.createElement('button');
  quizBtn.setAttribute('type', 'button');
  quizBtn.classList.add('quiz-cta');
  quizBtn.textContent = 'Take the quiz';
  quizBtn.addEventListener('click', () => {
    if (ctx.handlers?.onOpenQuiz) ctx.handlers.onOpenQuiz();
  });
  article.appendChild(quizBtn);
  
  return article;
}

/**
 * Render top navigation bar.
 * @param {Object} module - current module
 * @param {Object} ctx - context with modules array and handlers
 * @returns {HTMLElement}
 */
function renderTopNav(module, ctx) {
  const nav = document.createElement('nav');
  nav.classList.add('module-nav');
  
  // Back button
  const backBtn = document.createElement('button');
  backBtn.setAttribute('type', 'button');
  backBtn.textContent = ctx.backLabel || 'Back to list';
  backBtn.addEventListener('click', () => {
    if (ctx.handlers?.onBack) ctx.handlers.onBack();
  });
  nav.appendChild(backBtn);
  
  // Find current position
  const currentIndex = ctx.modules.findIndex(m => m.id === module.id);
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === ctx.modules.length - 1;
  
  // Previous button
  const prevBtn = document.createElement('button');
  prevBtn.setAttribute('type', 'button');
  prevBtn.textContent = 'Previous';
  prevBtn.disabled = isFirst;
  prevBtn.addEventListener('click', () => {
    if (ctx.handlers?.onPrev) ctx.handlers.onPrev();
  });
  nav.appendChild(prevBtn);
  
  // Next button
  const nextBtn = document.createElement('button');
  nextBtn.setAttribute('type', 'button');
  nextBtn.textContent = 'Next';
  nextBtn.disabled = isLast;
  nextBtn.addEventListener('click', () => {
    if (ctx.handlers?.onNext) ctx.handlers.onNext();
  });
  nav.appendChild(nextBtn);
  
  return nav;
}

/**
 * Render the Mark as read toggle button.
 * @param {Object} entry - progress entry or undefined
 * @param {Function} onToggleRead - handler (nextIsRead)
 * @returns {HTMLElement}
 */
function renderToggleReadButton(entry, onToggleRead) {
  const state = stateOf(entry);
  const isRead = state === 'read' || state === 'completed';
  
  const container = document.createElement('div');
  container.classList.add('toggle-read-container');
  
  const btn = document.createElement('button');
  btn.setAttribute('type', 'button');
  btn.setAttribute('aria-pressed', isRead ? 'true' : 'false');
  btn.classList.add('toggle-read');
  btn.textContent = 'Mark as read';
  
  btn.addEventListener('click', () => {
    if (onToggleRead) onToggleRead(!isRead);
  });
  
  const glyph = document.createElement('span');
  glyph.setAttribute('aria-hidden', 'true');
  glyph.textContent = isRead ? '☑' : '☐';
  
  const statusText = document.createElement('span');
  statusText.textContent = isRead ? 'Read' : 'Not read yet';
  
  container.appendChild(btn);
  container.appendChild(document.createTextNode(' '));
  container.appendChild(glyph);
  container.appendChild(document.createTextNode(' '));
  container.appendChild(statusText);
  
  return container;
}

/**
 * Render the Prepare for section.
 * @param {Object} prepares - { skills, lessons }
 * @param {Object} ctx - context with skills, lessons arrays and handlers
 * @returns {HTMLElement|null}
 */
function renderPrepareSection(prepares, ctx) {
  if (!prepares) return null;
  
  const buttons = [];
  
  // Skills
  const skills = ctx.skills || [];
  for (const skillId of prepares.skills || []) {
    const skill = skills.find(s => s.id === skillId);
    if (skill) {
      const btn = document.createElement('button');
      btn.setAttribute('type', 'button');
      btn.textContent = skill.title;
      btn.addEventListener('click', () => {
        if (ctx.handlers?.onOpenSkill) ctx.handlers.onOpenSkill(skillId);
      });
      buttons.push(btn);
    }
  }
  
  // Lessons
  const lessons = ctx.lessons || [];
  for (const lessonId of prepares.lessons || []) {
    const lesson = lessons.find(l => l.id === lessonId);
    if (lesson) {
      const btn = document.createElement('button');
      btn.setAttribute('type', 'button');
      btn.textContent = lesson.title;
      btn.addEventListener('click', () => {
        if (ctx.handlers?.onOpenLesson) ctx.handlers.onOpenLesson(lessonId);
      });
      buttons.push(btn);
    }
  }
  
  if (buttons.length === 0) {
    return null;
  }
  
  const section = document.createElement('section');
  section.classList.add('prepare-section');
  
  const heading = document.createElement('h2');
  heading.textContent = 'Prepare for';
  section.appendChild(heading);
  
  for (const btn of buttons) {
    section.appendChild(btn);
  }
  
  return section;
}
