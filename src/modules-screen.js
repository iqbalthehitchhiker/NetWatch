import { renderList } from './renderers/modules-list.js';
import { renderViewer } from './renderers/modules-viewer.js';
import { renderQuiz } from './renderers/modules-quiz.js';
import { answer, next, isDone, isAnswered, createQuizState, score, stateOf } from './modules.js';

export function createModulesScreen(deps) {
  const { root, modules, glossary, skills, lessons, storage, onOpenSkill, onOpenLesson } = deps;

  let view = 'list';
  let currentId = null;
  let quizState = null;
  let showSummary = false;
  let storageOk = true;
  let entries = {};

  function loadProgress() {
    const result = { ok: true, entries: {} };
    for (const mod of modules) {
      try {
        const state = storage.stateOf(mod.id);
        result.entries[mod.id] = { state };
      } catch {
        result.ok = false;
        storageOk = false;
      }
    }
    entries = result.entries;
    return result;
  }

  function markOpened(id) {
    const result = storage.markOpened(id);
    if (!result.ok) storageOk = false;
  }

  function setRead(id, val) {
    const result = storage.setRead(id, val);
    if (!result.ok) storageOk = false;
  }

  function recordQuiz(id, correct, total) {
    const result = storage.recordQuiz(id, correct, total);
    if (!result.ok) storageOk = false;
  }

  function resetAll() {
    const result = storage.resetAll();
    if (!result.ok) storageOk = false;
    showList();
  }

  function focusQuizFeedback() {
    setTimeout(() => {
      const feedback = root.querySelector('[data-quiz-feedback]');
      if (feedback) {
        feedback.setAttribute('tabindex', '-1');
        feedback.focus();
      }
    }, 0);
  }

  function showList() {
    view = 'list';
    currentId = null;
    const progress = loadProgress();
    const node = renderList(modules, { ok: storageOk && progress.ok, entries }, {
      onOpen: showModule,
      onReset: resetAll
    });
    root.replaceChildren(node);
    setTimeout(() => {
      const h1 = root.querySelector('h1');
      if (h1) {
        h1.setAttribute('tabindex', '-1');
        h1.focus();
      }
    }, 0);
  }

  function showModule(id) {
    const mod = modules.find(m => m.id === id);
    if (!mod) {
      showList();
      return;
    }

    view = 'viewer';
    currentId = id;
    markOpened(id);

    const currentIndex = modules.indexOf(mod);
    const prevModule = currentIndex > 0 ? modules[currentIndex - 1] : null;
    const nextModule = currentIndex < modules.length - 1 ? modules[currentIndex + 1] : null;

    let entry;
    try {
      entry = storage.getEntry ? storage.getEntry(id) : undefined;
    } catch {
      entry = undefined;
    }

    const node = renderViewer(mod, {
      glossary,
      modules,
      entry,
      skills,
      lessons,
      handlers: {
        onBack: showList,
        onPrev: prevModule ? () => showModule(prevModule.id) : null,
        onNext: nextModule ? () => showModule(nextModule.id) : null,
        onToggleRead: (nextVal) => {
          setRead(id, nextVal);
          showModule(id);
          setTimeout(() => {
            const toggle = root.querySelector('.toggle-read');
            if (toggle) toggle.focus();
          }, 0);
        },
        onOpenQuiz: () => {
          view = 'quiz';
          quizState = createQuizState(mod.quiz);
          showSummary = false;
          renderQuizView();
        },
        onOpenModule: showModule,
        onOpenSkill,
        onOpenLesson
      }
    });

    root.replaceChildren(node);

    if (typeof root.scrollIntoView === 'function') {
      root.scrollIntoView();
    }

    setTimeout(() => {
      const h1 = root.querySelector('h1');
      if (h1) {
        h1.setAttribute('tabindex', '-1');
        h1.focus();
      }
    }, 0);
  }

  function renderQuizView() {
    const mod = modules.find(m => m.id === currentId);
    if (!mod) return;

    const quiz = mod.quiz;
    const currentIndex = modules.indexOf(mod);
    const nextModule = currentIndex < modules.length - 1 ? modules[currentIndex + 1] : null;

    const node = renderQuiz(mod, quizState, { 
      showSummary,
      glossary,
      handlers: {
        onAnswer: (i) => {
          quizState = answer(quizState, i, quiz);
          if (isDone(quizState, quiz)) {
            const result = score(quizState, quiz);
            recordQuiz(currentId, result.correct, result.total);
            setRead(currentId, true);
          }
          renderQuizView();
          if (!isDone(quizState, quiz) || !showSummary) {
            focusQuizFeedback();
          }
        },
        onNext: () => {
          quizState = next(quizState, quiz);
          renderQuizView();
          setTimeout(() => {
            const prompt = root.querySelector('.quiz-prompt');
            if (prompt) {
              prompt.setAttribute('tabindex', '-1');
              prompt.focus();
            }
          }, 0);
        },
        onFinish: () => {
          showSummary = true;
          renderQuizView();
          setTimeout(() => {
            const h1 = root.querySelector('h1');
            if (h1) {
              h1.setAttribute('tabindex', '-1');
              h1.focus();
            }
          }, 0);
        },
        onRetry: () => {
          quizState = createQuizState(mod.quiz);
          showSummary = false;
          renderQuizView();
        },
        onNextModule: () => {
          if (nextModule) {
            showModule(nextModule.id);
          } else {
            showList();
          }
        },
        onBackToModule: () => {
          view = 'viewer';
          showModule(currentId);
        },
        onOpenModule: showModule
      }
    });

    root.replaceChildren(node);
  }

  function getView() {
    return view;
  }

  return { showList, showModule, getView };
}
