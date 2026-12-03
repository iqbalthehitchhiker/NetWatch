/**
 * src/renderers/modules-quiz.js
 * Renders the module quiz.
 */

import { renderBlock } from './modules.js';
import { isAnswered, isDone, score } from '../modules.js';

/**
 * Render the quiz UI.
 * @param {Object} module - the module with quiz array
 * @param {Object} state - quiz state from createQuizState
 * @param {Object} ctx - context { glossary, showSummary, handlers }
 * @returns {HTMLElement}
 */
export function renderQuiz(module, state, ctx) {
  const container = document.createElement('div');
  container.classList.add('module-quiz');
  
  // Safety checks
  if (!module || !module.quiz || module.quiz.length === 0 || !state) {
    const msg = document.createElement('p');
    msg.textContent = 'No quiz available.';
    container.appendChild(msg);
    return container;
  }
  
  const quiz = module.quiz;
  const done = isDone(state, quiz);
  
  // Show summary if done and showSummary flag is true
  if (done && ctx.showSummary) {
    return renderSummary(module, state, quiz, ctx);
  }
  
  // Show current question
  const currentQ = quiz[state.currentIndex];
  if (!currentQ) {
    const msg = document.createElement('p');
    msg.textContent = 'Question not found.';
    container.appendChild(msg);
    return container;
  }
  
  // Header
  const h1 = document.createElement('h1');
  h1.textContent = `Quiz: ${module.title}`;
  container.appendChild(h1);
  
  const meta = document.createElement('p');
  meta.classList.add('quiz-meta');
  meta.textContent = `Question ${state.currentIndex + 1} of ${quiz.length} · ${currentQ.tier}`;
  container.appendChild(meta);
  
  // Evidence (if present)
  if (currentQ.evidence) {
    const evidenceEl = renderEvidence(currentQ.evidence);
    if (evidenceEl) {
      container.appendChild(evidenceEl);
    }
  }
  
  // Prompt
  const promptEl = document.createElement('p');
  promptEl.classList.add('quiz-prompt');
  promptEl.appendChild(renderInline(currentQ.prompt, ctx.glossary));
  container.appendChild(promptEl);
  
  // Options
  const answered = isAnswered(state);
  const chosenIndex = answered ? state.answers[state.currentIndex] : null;
  
  for (let i = 0; i < currentQ.options.length; i++) {
    const option = currentQ.options[i];
    const optionDiv = renderOption(option, i, currentQ.correctIndex, chosenIndex, answered, ctx.handlers.onAnswer);
    container.appendChild(optionDiv);
  }
  
  // Feedback region (after answering)
  if (answered) {
    const feedback = renderFeedback(currentQ, chosenIndex);
    container.appendChild(feedback);
    
    // Next button or See results
    const isLast = state.currentIndex === quiz.length - 1;
    const btn = document.createElement('button');
    btn.setAttribute('type', 'button');
    btn.textContent = isLast ? 'See results' : 'Next question';
    btn.addEventListener('click', isLast ? ctx.handlers.onFinish : ctx.handlers.onNext);
    container.appendChild(btn);
  }
  
  return container;
}

/**
 * Render inline text with term references.
 * @param {string} text
 * @param {Object} glossary
 * @returns {DocumentFragment}
 */
function renderInline(text, glossary) {
  const fragment = document.createDocumentFragment();
  
  if (!text) {
    return fragment;
  }
  
  const pattern = /\{\{term:([\w-]+)\}\}/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    
    const termId = match[1];
    if (glossary && glossary[termId]) {
      parts.push({ 
        type: 'button', 
        termId, 
        term: glossary[termId].term,
        moduleId: glossary[termId].moduleId 
      });
    } else {
      parts.push({ type: 'text', value: match[0] });
    }
    
    lastIndex = pattern.lastIndex;
  }
  
  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  
  for (const part of parts) {
    if (part.type === 'text') {
      fragment.appendChild(document.createTextNode(part.value));
    } else if (part.type === 'button') {
      const btn = document.createElement('button');
      btn.setAttribute('type', 'button');
      btn.classList.add('term-link');
      btn.textContent = part.term;
      fragment.appendChild(btn);
    }
  }
  
  return fragment;
}

/**
 * Render evidence block.
 * @param {Object} evidence - { type, content } or { type, src, alt, caption }
 * @returns {HTMLElement|null}
 */
function renderEvidence(evidence) {
  if (!evidence) return null;
  
  if (evidence.type === 'text') {
    const pre = document.createElement('pre');
    pre.classList.add('quiz-evidence');
    pre.textContent = evidence.content;
    return pre;
  }
  
  if (evidence.type === 'figure') {
    return renderBlock(evidence, {});
  }
  
  return null;
}

/**
 * Render a single option.
 * @param {Object} option - { id, text, note }
 * @param {number} index - option index
 * @param {number} correctIndex
 * @param {number|null} chosenIndex
 * @param {boolean} answered
 * @param {Function} onAnswer
 * @returns {HTMLElement}
 */
function renderOption(option, index, correctIndex, chosenIndex, answered, onAnswer) {
  const div = document.createElement('div');
  div.classList.add('quiz-option');
  
  const btn = document.createElement('button');
  btn.setAttribute('type', 'button');
  btn.textContent = option.text;
  btn.disabled = answered;
  
  if (!answered) {
    btn.addEventListener('click', () => {
      onAnswer(index);
    });
  }
  
  div.appendChild(btn);
  
  // After answering, show label and note
  if (answered) {
    const isCorrect = index === correctIndex;
    const isChosen = index === chosenIndex;
    
    let label = '';
    if (isCorrect && isChosen) {
      label = 'Your answer (correct)';
    } else if (isCorrect) {
      label = 'Correct answer';
    } else if (isChosen) {
      label = 'Your answer (incorrect)';
    }
    
    if (label) {
      const labelEl = document.createElement('span');
      labelEl.classList.add('option-label');
      labelEl.textContent = label;
      div.appendChild(labelEl);
    }
    
    const note = document.createElement('p');
    note.classList.add('option-note');
    note.textContent = option.note;
    div.appendChild(note);
  }
  
  return div;
}

/**
 * Render feedback region.
 * @param {Object} question
 * @param {number} chosenIndex
 * @returns {HTMLElement}
 */
function renderFeedback(question, chosenIndex) {
  const feedback = document.createElement('div');
  feedback.setAttribute('data-quiz-feedback', '');
  feedback.setAttribute('tabindex', '-1');
  feedback.setAttribute('aria-live', 'polite');
  feedback.classList.add('quiz-feedback');
  
  const isCorrect = chosenIndex === question.correctIndex;
  const verdict = document.createElement('p');
  verdict.textContent = isCorrect ? 'Correct.' : 'Not quite.';
  feedback.appendChild(verdict);
  
  return feedback;
}

/**
 * Render quiz summary.
 * @param {Object} module
 * @param {Object} state
 * @param {Array} quiz
 * @param {Object} ctx
 * @returns {HTMLElement}
 */
function renderSummary(module, state, quiz, ctx) {
  const container = document.createElement('div');
  container.classList.add('quiz-summary');
  
  const h1 = document.createElement('h1');
  h1.textContent = `Quiz: ${module.title}`;
  container.appendChild(h1);
  
  const result = score(state, quiz);
  const resultText = document.createElement('p');
  resultText.classList.add('quiz-score');
  resultText.textContent = `You got ${result.correct} of ${result.total}`;
  container.appendChild(resultText);
  
  const btnTryAgain = document.createElement('button');
  btnTryAgain.setAttribute('type', 'button');
  btnTryAgain.textContent = 'Try again';
  btnTryAgain.addEventListener('click', ctx.handlers.onRetry);
  container.appendChild(btnTryAgain);
  
  const btnNextModule = document.createElement('button');
  btnNextModule.setAttribute('type', 'button');
  btnNextModule.textContent = 'Next module';
  btnNextModule.addEventListener('click', ctx.handlers.onNextModule);
  container.appendChild(btnNextModule);
  
  const btnBackToModule = document.createElement('button');
  btnBackToModule.setAttribute('type', 'button');
  btnBackToModule.textContent = 'Back to module';
  btnBackToModule.addEventListener('click', ctx.handlers.onBackToModule);
  container.appendChild(btnBackToModule);
  
  return container;
}

/**
 * Focus the quiz feedback element.
 * @param {HTMLElement} root - the quiz root element
 */
export function focusQuizFeedback(root) {
  if (!root) return;
  
  const feedback = root.querySelector('[data-quiz-feedback]');
  if (feedback) {
    feedback.focus();
  }
}
