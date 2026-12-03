/**
 * src/modules.js
 * Pure logic module for Learning Modules progress and quiz state.
 * No DOM, no fetch, storage is injected.
 */

// ─── Progress Functions ───────────────────────────────────────────────────────

/**
 * Load progress for given module IDs from storage.
 * @param {Storage} storage - localStorage-like object
 * @param {string[]} moduleIds - array of module IDs
 * @returns {Object} map of moduleId -> entry { openedAt?, readAt?, quizAt?, bestCorrect?, total? }
 */
export function loadProgress(storage, moduleIds) {
  if (!storage) return {};
  
  const progress = {};
  for (const id of moduleIds) {
    try {
      const key = `nw_module_${id}`;
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Validate shape: must be an object with expected fields
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          progress[id] = parsed;
        }
      }
    } catch {
      // Corrupt or missing entry -> skip
    }
  }
  return progress;
}

/**
 * Mark a module as opened (sets openedAt timestamp).
 * @param {Storage} storage
 * @param {string} moduleId
 * @returns {{ ok: boolean }}
 */
export function markOpened(storage, moduleId) {
  if (!storage) return { ok: false };
  
  try {
    const key = `nw_module_${moduleId}`;
    const existing = storage.getItem(key);
    let entry = {};
    
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          entry = parsed;
        }
      } catch {
        // Corrupt entry, start fresh
      }
    }
    
    // Only set openedAt if not already set
    if (!entry.openedAt) {
      entry.openedAt = new Date().toISOString();
    }
    
    storage.setItem(key, JSON.stringify(entry));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * Set or unset the read flag for a module.
 * @param {Storage} storage
 * @param {string} moduleId
 * @param {boolean} isRead
 * @returns {{ ok: boolean }}
 */
export function setRead(storage, moduleId, isRead) {
  if (!storage) return { ok: false };
  
  try {
    const key = `nw_module_${moduleId}`;
    const existing = storage.getItem(key);
    let entry = {};
    
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          entry = parsed;
        }
      } catch {
        // Corrupt entry, start fresh
      }
    }
    
    if (isRead) {
      entry.readAt = new Date().toISOString();
    } else {
      delete entry.readAt;
    }
    
    storage.setItem(key, JSON.stringify(entry));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * Record quiz completion for a module.
 * @param {Storage} storage
 * @param {string} moduleId
 * @param {number} correct - number of correct answers
 * @param {number} total - total number of questions
 * @returns {{ ok: boolean }}
 */
export function recordQuiz(storage, moduleId, correct, total) {
  if (!storage) return { ok: false };
  
  try {
    const key = `nw_module_${moduleId}`;
    const existing = storage.getItem(key);
    let entry = {};
    
    if (existing) {
      try {
        const parsed = JSON.parse(existing);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          entry = parsed;
        }
      } catch {
        // Corrupt entry, start fresh
      }
    }
    
    entry.quizAt = new Date().toISOString();
    entry.total = total;
    
    // Track best score
    if (entry.bestCorrect === undefined || correct > entry.bestCorrect) {
      entry.bestCorrect = correct;
    }
    
    storage.setItem(key, JSON.stringify(entry));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * Derive state from a progress entry.
 * @param {Object} entry - progress entry or undefined
 * @returns {'not-started' | 'in-progress' | 'read' | 'completed'}
 */
export function stateOf(entry) {
  if (!entry || !entry.openedAt) {
    return 'not-started';
  }
  
  if (entry.readAt && entry.quizAt) {
    return 'completed';
  }
  
  if (entry.readAt) {
    return 'read';
  }
  
  return 'in-progress';
}

/**
 * Reset all progress for given module IDs.
 * @param {Storage} storage
 * @param {string[]} moduleIds
 * @returns {{ ok: boolean }}
 */
export function resetAll(storage, moduleIds) {
  if (!storage) return { ok: false };
  
  try {
    for (const id of moduleIds) {
      const key = `nw_module_${id}`;
      storage.removeItem(key);
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// ─── Quiz State Functions ─────────────────────────────────────────────────────

/**
 * Create initial quiz state.
 * @param {Array} quiz - array of question objects
 * @returns {Object} state { currentIndex, answers }
 */
export function createQuizState(quiz) {
  return {
    currentIndex: 0,
    answers: [],
  };
}

/**
 * Record an answer and advance to next question.
 * @param {Object} state - current quiz state
 * @param {number} optionIndex - selected option index
 * @returns {Object} new state
 */
export function answer(state, optionIndex) {
  return {
    currentIndex: state.currentIndex + 1,
    answers: [...state.answers, optionIndex],
  };
}

/**
 * Check if quiz is complete.
 * @param {Object} state - current quiz state
 * @param {Array} quiz - array of question objects
 * @returns {boolean}
 */
export function isDone(state, quiz) {
  return state.answers.length >= quiz.length;
}

/**
 * Calculate score from completed quiz state.
 * @param {Object} state - current quiz state
 * @param {Array} quiz - array of question objects
 * @returns {{ correct: number, total: number }}
 */
export function score(state, quiz) {
  let correct = 0;
  for (let i = 0; i < state.answers.length && i < quiz.length; i++) {
    if (state.answers[i] === quiz[i].correctIndex) {
      correct++;
    }
  }
  return { correct, total: quiz.length };
}
