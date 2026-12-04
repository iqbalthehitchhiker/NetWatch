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
 * @returns {{ ok: boolean, entries: Object }} ok=false if storage throws; entries = map of moduleId -> sanitized entry
 */
export function loadProgress(storage, moduleIds) {
  if (!storage) {
    return { ok: false, entries: {} };
  }
  
  const entries = {};
  let ok = true;
  
  for (const id of moduleIds) {
    try {
      const entry = readEntry(storage, id);
      if (entry) {
        entries[id] = entry;
      }
    } catch {
      ok = false;
    }
  }
  
  return { ok, entries };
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
    const entry = readEntry(storage, moduleId) || {};
    
    // Only set openedAt if not already set
    if (!entry.openedAt) {
      entry.openedAt = new Date().toISOString();
    }
    
    writeEntry(storage, moduleId, entry);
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
    const entry = readEntry(storage, moduleId) || {};
    
    if (isRead) {
      entry.readAt = new Date().toISOString();
    } else {
      delete entry.readAt;
    }
    
    writeEntry(storage, moduleId, entry);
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
  if (!Number.isInteger(correct) || !Number.isInteger(total)) return { ok: false };
  
  try {
    const entry = readEntry(storage, moduleId) || {};
    
    entry.quizAt = new Date().toISOString();
    entry.total = total;
    
    // Track best score
    if (entry.bestCorrect === undefined || correct > entry.bestCorrect) {
      entry.bestCorrect = correct;
    }
    
    writeEntry(storage, moduleId, entry);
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
  if (!entry) {
    return 'not-started';
  }
  
  const hasOpened = entry.openedAt && typeof entry.openedAt === 'string' && entry.openedAt.length > 0;
  const hasRead = entry.readAt && typeof entry.readAt === 'string' && entry.readAt.length > 0;
  const hasQuiz = entry.quizAt && typeof entry.quizAt === 'string' && entry.quizAt.length > 0;
  
  if (!hasOpened && !hasRead && !hasQuiz) {
    return 'not-started';
  }
  
  // Module is completed as soon as quiz is finished
  if (hasQuiz) {
    return 'completed';
  }
  
  if (hasRead) {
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
 * Record an answer for the CURRENT question. Does NOT advance.
 * @param {Object} state - current quiz state
 * @param {number} optionIndex - selected option index
 * @param {Array} quiz - array of question objects
 * @returns {Object} new state (unchanged if invalid)
 */
export function answer(state, optionIndex, quiz) {
  if (!Number.isInteger(optionIndex)) return state;
  if (isDone(state, quiz)) return state;
  if (isAnswered(state)) return state;
  
  const currentQ = quiz[state.currentIndex];
  if (!currentQ || optionIndex < 0 || optionIndex >= currentQ.options.length) {
    return state;
  }
  
  return {
    currentIndex: state.currentIndex,
    answers: [...state.answers, optionIndex],
  };
}

/**
 * Advance to next question (only if current is answered).
 * @param {Object} state - current quiz state
 * @param {Array} quiz - array of question objects
 * @returns {Object} new state
 */
export function next(state, quiz) {
  if (!isAnswered(state)) return state;
  if (isDone(state, quiz)) return state;
  
  return {
    currentIndex: state.currentIndex + 1,
    answers: state.answers,
  };
}

/**
 * Check if current question is answered.
 * @param {Object} state - current quiz state
 * @returns {boolean}
 */
export function isAnswered(state) {
  return state.answers.length > state.currentIndex;
}

/**
 * Check if quiz is complete (all questions answered).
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


// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Read and sanitize an entry from storage.
 * @param {Storage} storage
 * @param {string} moduleId
 * @returns {Object|null} sanitized entry or null
 */
function readEntry(storage, moduleId) {
  const key = `nw_module_${moduleId}`;
  const raw = storage.getItem(key);
  if (!raw) return null;
  
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    
    // Sanitize: keep only valid fields
    const sanitized = {};
    
    if (typeof parsed.openedAt === 'string' && parsed.openedAt.length > 0) {
      sanitized.openedAt = parsed.openedAt;
    }
    
    if (typeof parsed.readAt === 'string' && parsed.readAt.length > 0) {
      sanitized.readAt = parsed.readAt;
    }
    
    if (typeof parsed.quizAt === 'string' && parsed.quizAt.length > 0) {
      sanitized.quizAt = parsed.quizAt;
    }
    
    if (Number.isFinite(parsed.bestCorrect) && parsed.bestCorrect >= 0 && Number.isInteger(parsed.bestCorrect)) {
      sanitized.bestCorrect = parsed.bestCorrect;
    }
    
    if (Number.isFinite(parsed.total) && parsed.total >= 0 && Number.isInteger(parsed.total)) {
      sanitized.total = parsed.total;
    }
    
    return Object.keys(sanitized).length > 0 ? sanitized : null;
  } catch {
    return null;
  }
}

/**
 * Write an entry to storage.
 * @param {Storage} storage
 * @param {string} moduleId
 * @param {Object} entry
 */
function writeEntry(storage, moduleId, entry) {
  const key = `nw_module_${moduleId}`;
  storage.setItem(key, JSON.stringify(entry));
}

/**
 * modulesPreparing — Find modules that prepare for a given skill or lesson.
 * @param {Array} modules - array of module objects
 * @param {string} kind - 'skills' or 'lessons'
 * @param {string} id - skill or lesson id
 * @returns {Array} - modules whose prepares[kind] includes id, in modules order
 */
export function modulesPreparing(modules, kind, id) {
  if (!modules || !Array.isArray(modules)) return [];
  if (kind !== 'skills' && kind !== 'lessons') return [];
  if (!id) return [];
  
  return modules.filter(m => {
    if (!m.prepares || !m.prepares[kind]) return false;
    return m.prepares[kind].includes(id);
  });
}
