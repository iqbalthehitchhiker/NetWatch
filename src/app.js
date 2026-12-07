/**
 * src/app.js
 * Entry point and application controller.
 * Owns: screen routing, modal logic, explain panel, sim bootstrap, event wiring.
 */

import { LESSONS, SKILLS, DEVICE_TYPES, TOPOLOGIES } from './lessons.js';
import { MODULES, GLOSSARY } from './modules-content.js';
import { EXPLAIN_CONTENT } from './explain-content.js';
import { createInitialState, tick, findNode, pushLog } from './engine.js';
import {
  setStudentSession, getSessionToken, getCurrentMode,
  getStudentName, getStudentNPM, clearStudentSession,
  setInstructorToken, getInstructorToken, clearInstructorToken,
  getCurrentRole, getStudentDisplayName, setStudentDisplayName,
} from './auth.js';
import * as api from './api.js';
import { validateLoginForm, formatWelcomeName, validateAdminResetForm } from './utils.js';
import { computeScore, SC_CORRECT, SC_WRONG } from './scoring.js';
import { renderStatBar, renderDeviceGrid }  from './renderers/overview.js';
import { renderTopologySVG, renderTopologyColors } from './renderers/topology.js';
import { renderAlerts }  from './renderers/alerts.js';
import { renderPackets } from './renderers/packets.js';
import { initCharts, updateCharts } from './renderers/charts.js';
import { renderLogs }    from './renderers/logs.js';
import {
  startSelfCheck, teardownSelfCheck, isSelfCheckActive,
  selfCheckNext, selfCheckSkip, skipSelfCheck,
  minimizeSelfCheck, reopenSelfCheck,
  getSelfCheckProgress,
} from './self-check.js';
import { createModulesScreen } from './modules-screen.js';
import { modulesPreparing } from './modules.js';
import { renderModuleLinks } from './renderers/modules-links.js';

// ─── Module-level state ───────────────────────────────────────────────────────

let simState       = null;
let simTimer       = null;
let clockTimer     = null;
let packetFilter   = 'all';
let pendingLessonId = null;
let _pendingSkill   = null;   // skill whose self-check should run when student clicks the button
let _currentAttemptId = null; // Quiz mode: attempt ID from POST /api/attempts

// ─── Teach-mode completion markers (in-memory, no backend) ───────────────────
// Tracks which skill IDs have had their self-check completed this session.
// Exported for test introspection.
export const completedSkills = new Set();

// ─── Theme toggle ─────────────────────────────────────────────────────────────

const THEME_KEY = 'nw_theme';

/**
 * Hide the modules screen and clear Learn tab active state.
 */
function hideModulesScreen() {
  const modulesScreen = document.getElementById('screen-modules');
  if (modulesScreen) modulesScreen.classList.add('hidden');
  
  const learnTab = document.getElementById('gnav-learn');
  if (learnTab) {
    learnTab.classList.remove('active');
    if (typeof learnTab.removeAttribute === 'function') {
      learnTab.removeAttribute('aria-current');
    }
  }
}

/**
 * Apply a theme class to <html> and persist the choice.
 * Called on startup (from DOMContentLoaded) and on user toggle.
 *
 * @param {'light'|'dark'} theme
 */
export function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.remove('theme-light', 'theme-dark');
  root.classList.add('theme-' + theme);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(THEME_KEY, theme);
  }
  _updateThemeLabels(theme);
}

export function toggleTheme() {
  const current = document.documentElement.classList.contains('theme-dark') ? 'dark' : 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

function _updateThemeLabels(theme) {
  const label = theme === 'dark' ? 'Light' : 'Dark';   // label = what clicking will switch TO
  ['theme-label-global', 'theme-label-landing', 'theme-label-app'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = label;
  });
}

// ─── Exit confirmation gate ───────────────────────────────────────────────────

// One pending callback — set before opening the confirm modal, consumed by confirmExit().
let _exitCallback = null;

/**
 * Show the exit confirmation modal if a simulation is currently loaded,
 * otherwise call the callback immediately (nothing to lose).
 *
 * @param {Function} callback  — the navigation action to perform if confirmed
 */
function _guardedExit(callback) {
  if (!simState) {
    // Not inside a simulation — proceed without asking.
    callback();
    return;
  }
  _exitCallback = callback;
  openModal('modal-exit-confirm');
}

/** Called by the "Leave" button in the exit confirmation modal. */
export function confirmExit() {
  closeModal('modal-exit-confirm');
  const cb = _exitCallback;
  _exitCallback = null;
  if (cb) cb();
}

/** Called by the "Stay" button — just close the modal, no navigation. */
export function cancelExit() {
  _exitCallback = null;
  closeModal('modal-exit-confirm');
}

/**
 * handleLogoClick() — replaces the raw goToLanding() call on the topbar logo.
 * Adds the exit confirmation gate when inside a simulation.
 */
export function handleLogoClick() {
  _guardedExit(goToLanding);
}

/**
 * handleBackNav() — replaces the raw exitSimulation() call on the ← Back button.
 * Adds the exit confirmation gate when inside a simulation.
 */
export function handleBackNav() {
  _guardedExit(exitSimulation);
}

// ─── Self-check resume indicator ──────────────────────────────────────────────

/**
 * Show or hide the #btn-sc-resume button in the lesson bar.
 * Visible only in Teach mode when an in-progress self-check run exists that
 * is past question 1 (i.e. there is meaningful progress worth resuming).
 * Called from: launchSimulation(), selfCheckNext() (via exported hook),
 *              teardownSelfCheck(), startSelfCheck().
 */
export function updateSelfCheckResumeBtn() {
  const btn = document.getElementById('btn-sc-resume');
  if (!btn) return;
  const prog = getSelfCheckProgress();
  // Show resume only in teach mode and when past Q1.
  const inTeach = typeof getCurrentMode === 'function' && getCurrentMode() === 'teach';
  if (inTeach && prog.active && prog.idx >= 1) {
    btn.classList.remove('hidden');
    btn.title = `Resume Self-Check — Q${prog.idx + 1}/${prog.total}`;
  } else {
    btn.classList.add('hidden');
  }
}

// ─── Teach-mode self-check tally (Part B) ────────────────────────────────────
// Ephemeral in-memory score counter for the active self-check run.
// Resets whenever startSelfCheck fires (i.e. a fresh run begins).
// NEVER sent to any backend endpoint. NEVER shown outside the active
// Teach-mode self-check UI.

let _scTally = 0;   // running point total for current self-check run

/**
 * Reset the tally to 0 and hide the display.
 * Called at the start of every fresh self-check run.
 */
export function resetScTally() {
  _scTally = 0;
  _renderScTally();
}

/**
 * Apply a delta to the tally and re-render.
 * @param {number} delta  — positive (correct) or negative (wrong)
 */
export function adjustScTally(delta) {
  _scTally += delta;
  _renderScTally();
}

/** Read-only accessor for tests. */
export function getScTally() { return _scTally; }

function _renderScTally() {
  const el = document.getElementById('sc-tally');
  if (!el) return;

  const prog = getSelfCheckProgress();
  if (!prog.active) {
    el.classList.add('hidden');
    el.classList.remove('tally-positive', 'tally-negative', 'tally-zero');
    return;
  }

  el.classList.remove('hidden');
  el.classList.remove('tally-positive', 'tally-negative', 'tally-zero');
  if      (_scTally > 0) el.classList.add('tally-positive');
  else if (_scTally < 0) el.classList.add('tally-negative');
  else                   el.classList.add('tally-zero');

  const sign = _scTally > 0 ? '+' : '';
  el.textContent = `SC ${sign}${_scTally} pts`;

  // Mirror to global nav Teach score slot
  updateGlobalNav();
}

// ─── Global Nav update ────────────────────────────────────────────────────────

/**
 * updateGlobalNav()
 *
 * Single function that keeps the persistent #global-nav in sync with app state.
 * Reads ONLY from existing canonical sources — no duplicate state flags:
 *   • simState        — null = not in a simulation
 *   • getCurrentMode() — 'teach' | 'quiz' | null
 *   • getScTally()    — ephemeral Teach tally
 *   • simState.hintsUsed / simState.wrongAnswers — for live Quiz score
 *
 * Call sites:
 *   launchSimulation(), exitSimulation(), goToLanding(),
 *   adjustScTally(), _renderScTally(), openSelfCheck() callbacks
 *
 * Never called from engine.js or self-check.js — those remain DOM-free.
 */
export function updateGlobalNav() {
  const inSim = simState !== null;
  const mode  = getCurrentMode();   // 'teach' | 'quiz' | null
  
  // true on every non-simulation screen (full navbar); false in simulation (compact bar)
  const appEl = document.getElementById('app');
  const isLanding = !inSim && !(appEl && appEl.classList.contains('active'));

  // ── landing nav links (shown only on landing screen) ────────────────────
  const landingNav = document.getElementById('gnav-landing-nav');
  if (landingNav) {
    if (isLanding) landingNav.classList.remove('hidden');
    else           landingNav.classList.add('hidden');
  }

  // ── auth slot (shown on ALL screens now) ─────────────────────────────────
  const authSlot = document.getElementById('gnav-auth-slot');
  const guestLinks = document.getElementById('gnav-guest-links');
  const loginBtn = document.getElementById('gnav-login-btn');
  const instructorLoginBtn = document.getElementById('gnav-instructor-login-btn');
  const profile = document.getElementById('gnav-profile');
  const profileName = document.getElementById('gnav-profile-name');
  const roleBadge = document.getElementById('gnav-role-badge');
  const profileMeta = document.getElementById('gnav-profile-meta');
  const attemptsSpan = document.getElementById('gnav-attempts');
  const myResultsBtn = document.getElementById('gnav-my-results-btn');

  if (authSlot) {
    // Always show the auth slot (not just on landing)
    authSlot.classList.remove('hidden');
    
    // Check role: instructor takes priority, then student
    const role = getCurrentRole();
    
    if (role === 'instructor') {
      // Instructor logged in: show profile with instructor badge
      guestLinks.classList.add('hidden');
      profile.classList.remove('hidden');
      
      // Get instructor name from token (decode JWT payload)
      const token = getInstructorToken();
      let name = 'Instructor';
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          name = payload.name || 'Instructor';
        } catch { /* use default */ }
      }
      profileName.textContent = name;
      
      // Show instructor badge
      roleBadge.classList.remove('hidden', 'role-student');
      roleBadge.classList.add('role-instructor');
      roleBadge.textContent = 'Instructor';
      
      // Hide student-specific meta
      profileMeta.classList.add('hidden');
      attemptsSpan.classList.add('hidden');
      myResultsBtn.classList.add('hidden');
      
    } else if (role === 'student') {
      // Student logged in: show profile with student badge
      guestLinks.classList.add('hidden');
      profile.classList.remove('hidden');
      
      profileName.textContent = getStudentName() || 'Student';
      
      // Show student badge
      roleBadge.classList.remove('hidden', 'role-instructor');
      roleBadge.classList.add('role-student');
      roleBadge.textContent = 'Student';
      
      // Show student-specific meta (attempts, my results)
      profileMeta.classList.remove('hidden');
      myResultsBtn.classList.remove('hidden');
      
      // Show attempts count if we're in a lesson context
      // (This will be populated by showLessonSelectScreen for each card)
      attemptsSpan.classList.add('hidden'); // Hide by default, shown per-lesson context
      
    } else {
      // Guest: show login buttons
      guestLinks.classList.remove('hidden');
      profile.classList.add('hidden');
    }
  }

  // ── sim context group (mode badge + score) ──────────────────────────────
  const ctx = document.getElementById('gnav-sim-ctx');
  if (ctx) {
    if (inSim) ctx.classList.remove('hidden');
    else       ctx.classList.add('hidden');
  }

  // ── mode badges ──────────────────────────────────────────────────────────
  const teachBadge = document.getElementById('gnav-mode-teach');
  const quizBadge  = document.getElementById('gnav-mode-quiz');
  if (teachBadge) teachBadge.classList.toggle('hidden', !(inSim && mode === 'teach'));
  if (quizBadge)  quizBadge.classList.toggle('hidden',  !(inSim && mode === 'quiz'));

  // ── score slots ───────────────────────────────────────────────────────────
  const teachScore = document.getElementById('gnav-score-teach');
  const quizScore  = document.getElementById('gnav-score-quiz');

  if (teachScore) {
    const prog = getSelfCheckProgress();
    if (inSim && mode === 'teach' && prog.active) {
      const sign = _scTally > 0 ? '+' : '';
      teachScore.textContent = `SC ${sign}${_scTally} pts`;
      teachScore.classList.remove('hidden');
    } else {
      teachScore.classList.add('hidden');
    }
  }

  if (quizScore) {
    if (inSim && mode === 'quiz' && simState) {
      const { SCORE_BASE, HINT_PENALTY, WRONG_PENALTY } = { SCORE_BASE: 100, HINT_PENALTY: 10, WRONG_PENALTY: 20 };
      const live = Math.max(0, SCORE_BASE - simState.hintsUsed * HINT_PENALTY - simState.wrongAnswers * WRONG_PENALTY);
      quizScore.textContent = `Score: ${live} / 100`;
      quizScore.classList.remove('hidden');
    } else {
      quizScore.classList.add('hidden');
    }
  }
}

// ─── Explain Panel ────────────────────────────────────────────────────────────
// EXPLAIN_CONTENT is imported from ./explain-content.js (pure data, no DOM dependency)

export function showExplainPanel(key) {
  if (getCurrentMode() !== 'teach') return;
  const entry = EXPLAIN_CONTENT[key] || EXPLAIN_CONTENT['fallback'];
  document.getElementById('ep-title').textContent = entry.title;
  document.getElementById('ep-body').textContent  = entry.body;
  document.getElementById('explain-panel').classList.remove('hidden');
}

export function closeExplainPanel() {
  document.getElementById('explain-panel').classList.add('hidden');
}

// ─── Modal helpers ────────────────────────────────────────────────────────────

function openModal(id)  { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { 
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function closeAllModals() {
  ['modal-login','modal-blocked','modal-admin-reset','modal-instructor-login','modal-my-results',
   'modal-hint','modal-diagnosis','modal-device','modal-display-name'].forEach(closeModal);
}

// ─── Leaderboard ──────────────────────────────────────────────────────────────

let _lbReq = 0;
let _lbReady = false;
let _postLoginAction = null;

function _markAssessmentsTab(on) {
  const el = document.getElementById('gnav-assessments');
  if (!el) return;
  if (el.classList && typeof el.classList.toggle === 'function') {
    el.classList.toggle('active', on);
  }
  if (typeof el.setAttribute === 'function') {
    if (on) {
      el.setAttribute('aria-current', 'page');
    } else if (typeof el.removeAttribute === 'function') {
      el.removeAttribute('aria-current');
    } else {
      el.setAttribute('aria-current', '');
    }
  }
}

export function openAssessments() {
  const role = getCurrentRole();
  if (role === 'student') { openLeaderboard(); return; }
  if (role === 'instructor') { showNotification('Assessments are available to student accounts.'); return; }
  pendingLessonId = null;                 // guest: log in first, then land on the leaderboard
  _postLoginAction = openLeaderboard;
  openModal('modal-login');
}

function _fmtDuration(s) {
  if (!Number.isFinite(s)) return '-';
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function _lbRankCell(tr, rank) {
  const td = document.createElement('td');
  if (rank >= 1 && rank <= 3) {
    const span = document.createElement('span');
    span.className = `lb-rank lb-rank-${rank}`;
    span.textContent = String(rank);
    td.appendChild(span);
  } else {
    td.textContent = String(rank);
  }
  tr.appendChild(td);
}

function _lbProgressCell(tr, done, total) {
  const td = document.createElement('td');
  const container = document.createElement('div');
  container.className = 'lb-progress';
  
  const text = document.createElement('div');
  text.textContent = `${done} of ${total}`;
  container.appendChild(text);
  
  const track = document.createElement('div');
  track.className = 'lb-progress-track';
  track.setAttribute('aria-hidden', 'true');
  
  const fill = document.createElement('div');
  fill.className = 'lb-progress-fill';
  const percentage = Math.min(100, Math.max(0, Math.round(100 * done / total)));
  fill.style.width = percentage + '%';
  
  track.appendChild(fill);
  container.appendChild(track);
  td.appendChild(container);
  tr.appendChild(td);
}

function _lbCell(tr, text, cls) {
  const td = document.createElement('td');
  td.textContent = String(text);
  if (cls) td.className = cls;
  tr.appendChild(td);
}

function _lbHeader(overall) {
  const thead = document.getElementById('lb-thead');
  thead.replaceChildren();
  const tr = document.createElement('tr');
  const cols = overall
    ? ['Rank', 'Name', 'Total score', 'Lessons', 'Avg', 'Total time']
    : ['Rank', 'Name', 'Score', 'Time to diagnose'];
  cols.forEach(c => { const th = document.createElement('th'); th.textContent = c; tr.appendChild(th); });
  thead.appendChild(tr);
}

async function _loadLeaderboard() {
  const mine = ++_lbReq;
  const lesson = document.getElementById('lb-lesson').value;
  const sort = document.getElementById('lb-sort').value;
  const status = document.getElementById('lb-status');
  const tbody = document.getElementById('lb-tbody');
  const overall = lesson === 'overall';

  status.textContent = 'Loading...';
  tbody.replaceChildren();
  _lbHeader(overall);

  const res = await api.fetchLeaderboard({ lesson, sort });
  if (mine !== _lbReq) return;

  if (!res.ok) { status.textContent = res.error; return; }

  if (res.rows.length === 0) {
    status.textContent = 'No results yet.';
    return;
  }

  status.textContent = '';
  res.rows.forEach(r => {
    const tr = document.createElement('tr');
    _lbRankCell(tr, r.rank);
    _lbCell(tr, r.displayName);
    _lbCell(tr, r.score);
    if (overall) {
      _lbProgressCell(tr, r.lessonsDone, LESSONS.length);
      const avgText = Number.isFinite(r.avgScore) ? Number(r.avgScore).toFixed(1) : '-';
      _lbCell(tr, avgText);
    }
    _lbCell(tr, _fmtDuration(r.durationSeconds), 'lb-time');
    tbody.appendChild(tr);
  });
}

function _syncLbControls() {
  const lessonSel = document.getElementById('lb-lesson');
  const sortSel = document.getElementById('lb-sort');
  const note = document.getElementById('lb-note');
  
  // Sync lesson chips
  const chips = document.querySelectorAll('.lb-chip');
  chips.forEach(chip => {
    chip.setAttribute('aria-pressed', chip.dataset.lesson === lessonSel.value ? 'true' : 'false');
  });
  
  // Sync sort toggle
  const toggleBtns = document.querySelectorAll('.lb-seg-btn');
  toggleBtns.forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.sort === sortSel.value ? 'true' : 'false');
  });
  
  // Update note text
  const lesson = lessonSel.value;
  const sort = sortSel.value;
  const overall = lesson === 'overall';
  const suffix = ' If fewer than 10 students have a result, all of them are shown.';
  
  if (overall && sort === 'score') {
    note.textContent = 'Top 10 by total score. Each lesson counts a student\'s best attempt. Ties are broken by the shorter total time.' + suffix;
  } else if (overall && sort === 'speed') {
    note.textContent = 'The same top 10 by total score, re-ordered by lessons completed, then total time.' + suffix;
  } else if (!overall && sort === 'score') {
    note.textContent = 'Top 10 by best score for this lesson. Ties are broken by the faster time.' + suffix;
  } else {
    note.textContent = 'The same top 10 by best score, re-ordered by time. This is not a list of the fastest students overall.' + suffix;
  }
}

function _showLeaderboard() {
  if (!_lbReady) {
    const sel = document.getElementById('lb-lesson');
    const chipsContainer = document.getElementById('lb-lesson-chips');
    const all = document.createElement('option');
    all.value = 'overall'; all.textContent = 'Overall';
    sel.appendChild(all);
    LESSONS.forEach(l => {
      const o = document.createElement('option');
      o.value = l.id; o.textContent = l.title;
      sel.appendChild(o);
    });
    
    // Build chips from options
    const options = sel.querySelectorAll('option');
    options.forEach(opt => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'lb-chip';
      chip.dataset.lesson = opt.value;
      chip.setAttribute('aria-pressed', 'false');
      chip.textContent = opt.textContent;
      chip.addEventListener('click', () => {
        sel.value = chip.dataset.lesson;
        sel.dispatchEvent(new Event('change'));
        _syncLbControls();
      });
      chipsContainer.appendChild(chip);
    });
    
    // Build sort toggle from options
    const sortSel = document.getElementById('lb-sort');
    const toggleContainer = document.getElementById('lb-sort-seg');
    const sortOptions = sortSel.querySelectorAll('option');
    sortOptions.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lb-seg-btn';
      btn.dataset.sort = opt.value;
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = opt.textContent;
      btn.addEventListener('click', () => {
        sortSel.value = btn.dataset.sort;
        sortSel.dispatchEvent(new Event('change'));
        _syncLbControls();
      });
      toggleContainer.appendChild(btn);
    });
    
    sel.addEventListener('change', _loadLeaderboard);
    sortSel.addEventListener('change', _loadLeaderboard);
    
    // Extra listeners to sync controls on any change
    sel.addEventListener('change', _syncLbControls);
    sortSel.addEventListener('change', _syncLbControls);
    
    _lbReady = true;
  }
  _syncLbControls();
  document.getElementById('lb-my-name').textContent = getStudentDisplayName() || 'your default name';
  document.getElementById('screen-leaderboard').classList.remove('hidden');
  _markAssessmentsTab(true);
  updateGlobalNav();
  _loadLeaderboard();
}

export function openLeaderboard() {
  if (getCurrentRole() !== 'student') return;
  _guardedExit(() => {
    goToLanding();
    document.getElementById('screen-landing').classList.add('hidden');
    _showLeaderboard();
  });
}

export function closeLeaderboard() { goToLanding(); }

export function openDisplayNameModal() {
  document.getElementById('dn-input').value = getStudentDisplayName() || '';
  document.getElementById('dn-err').classList.add('hidden');
  openModal('modal-display-name');
}

export function closeDisplayNameModal() { closeModal('modal-display-name'); }

export async function saveDisplayName() {
  const btn = document.getElementById('dn-save-btn');
  const err = document.getElementById('dn-err');
  btn.disabled = true;
  const res = await api.updateDisplayName(document.getElementById('dn-input').value);
  btn.disabled = false;
  if (res.ok) {
    setStudentDisplayName(res.displayName);
    document.getElementById('lb-my-name').textContent = res.displayName;
    closeModal('modal-display-name');
    _loadLeaderboard();
  } else {
    err.textContent = res.error;
    err.classList.remove('hidden');
  }
}

// ─── Landing screen ───────────────────────────────────────────────────────────

/**
 * showLessonSelectScreen()
 *
 * The canonical function for navigating TO the lesson-select screen.
 * Always shows #lesson-grid and hides #skill-grid, so no prior mode state
 * can bleed into this entry point.
 *
 * Rule: every navigation action that should land on "lesson select" calls
 * this function — never raw classList manipulation on #screen-select at
 * call sites. proceedToTeach() is the ONLY exception, because it
 * intentionally shows the skill grid instead.
 */
function showLessonSelectScreen() {
  hideModulesScreen();
  document.getElementById('lesson-grid').style.display = '';
  document.getElementById('skill-grid').style.display  = 'none';
  document.getElementById('screen-select').classList.remove('hidden');
  updateGlobalNav();
}

/**
 * showSkillSelectScreen()
 *
 * Mirror of showLessonSelectScreen() for the Teach path.
 * Atomically shows #skill-grid, hides #lesson-grid, and unhides #screen-select.
 * Called by exitSimulation() when the session mode is 'teach'.
 */
function showSkillSelectScreen() {
  hideModulesScreen();
  document.getElementById('skill-grid').style.display  = '';
  document.getElementById('lesson-grid').style.display = 'none';
  document.getElementById('screen-select').classList.remove('hidden');
  updateGlobalNav();
}

/**
 * proceedToLessons() — "Take a scenario" path from landing.
 * Goes to lesson select (quiz grid). Mode is already decided: Quiz.
 */
export function proceedToLessons() {
  sessionStorage.setItem('nw_intro_seen', '1');
  document.getElementById('screen-landing').classList.add('hidden');
  showLessonSelectScreen();
}

/**
 * proceedToTeach() — "Learn the tool" path from landing.
 * Goes to skill select (teach grid). Mode is already decided: Teach.
 * No login required.
 */
export function proceedToTeach() {
  sessionStorage.setItem('nw_intro_seen', '1');
  document.getElementById('screen-landing').classList.add('hidden');
  hideModulesScreen();
  // Show skill grid, hide lesson grid — teach path
  document.getElementById('lesson-grid').style.display = 'none';
  document.getElementById('skill-grid').style.display  = '';
  document.getElementById('screen-select').classList.remove('hidden');
  updateGlobalNav();
}

/**
 * Return to the landing screen from anywhere in the app.
 *
 * No confirmation prompt is shown, even mid-simulation in Quiz Mode.
 * Reasoning: the attempt counter is incremented server-side when the
 * simulation loads (POST /api/attempts), before any diagnosis is submitted.
 * Navigating away is therefore identical in effect to closing the tab —
 * the attempt is already counted, no result record exists yet. Adding a
 * prompt would imply the student can save or pause their attempt, which
 * is not supported. The cost of navigating away (one consumed attempt) is
 * the same whether or not a prompt is shown.
 */
export function goToLanding() {
  // Stop simulation timers. Session is intentionally NOT cleared here —
  // a refresh or navigation back to landing must keep the login (Task 30).
  stopSimTimers();
  simState        = null;
  pendingLessonId = null;
  _currentAttemptId = null;
  packetFilter    = 'all';

  document.body.classList.remove('quiz-mode');
  document.getElementById('topbar-mode-badge').classList.add('hidden');
  document.getElementById('topbar-welcome').classList.add('hidden');
  document.getElementById('topbar-div-mode').style.display = 'none';
  closeExplainPanel();
  closeAllModals();

  // Hide ALL non-landing screens
  document.getElementById('app').classList.remove('active');
  document.getElementById('screen-select').classList.add('hidden');
  document.getElementById('screen-manage-students').classList.add('hidden');
  const lbScreen = document.getElementById('screen-leaderboard');
  if (lbScreen) lbScreen.classList.add('hidden');
  hideModulesScreen();
  _markAssessmentsTab(false);

  // Clear the "seen" flag so the landing screen renders fully again
  sessionStorage.removeItem('nw_intro_seen');
  document.getElementById('screen-landing').classList.remove('hidden');
  updateGlobalNav();   // Update nav state now that landing is visible

  // Scroll back to top in case the user had scrolled down
  window.scrollTo(0, 0);
}

// ─── Modules (Learn) screen ───────────────────────────────────────────────────

let _modulesScreen = null;

/**
 * safeLocalStorage() — returns localStorage or null if unavailable.
 */
function safeLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Open the Learn modules screen.
 * Does nothing if a simulation is active.
 */
export function openModules() {
  // Block if simulation is running
  if (document.getElementById('app').classList.contains('active')) {
    return;
  }

  _enterModules();
  _modulesScreen.setReturnHandler(null);
  _modulesScreen.showList();
}

/**
 * openModule — Open a specific module directly (from a card).
 * Returns to the specified screen (skills/lessons/landing) when Back is clicked.
 * Does nothing if a simulation is active.
 */
export function openModule(moduleId, returnTo) {
  // Block if simulation is running
  if (document.getElementById('app').classList.contains('active')) {
    return;
  }

  _enterModules();
  
  // Set return handler based on returnTo parameter
  _modulesScreen.setReturnHandler(() => {
    if (returnTo === 'skills') {
      showSkillSelectScreen();
    } else if (returnTo === 'lessons') {
      showLessonSelectScreen();
    } else {
      goToLanding();
    }
  });
  
  _modulesScreen.showModule(moduleId);
}

/**
 * _enterModules — Private helper to show modules screen and initialize controller.
 * Sets Learn tab active and updates global nav.
 */
function _enterModules() {
  // Hide all other screens
  document.getElementById('screen-landing').classList.add('hidden');
  document.getElementById('screen-select').classList.add('hidden');
  document.getElementById('screen-manage-students').classList.add('hidden');
  const lbScreen = document.getElementById('screen-leaderboard');
  if (lbScreen) lbScreen.classList.add('hidden');

  // Show modules screen
  document.getElementById('screen-modules').classList.remove('hidden');

  // Create controller lazily
  if (!_modulesScreen) {
    _modulesScreen = createModulesScreen({
      root: document.getElementById('modules-root'),
      modules: MODULES,
      glossary: GLOSSARY,
      skills: SKILLS,
      lessons: LESSONS,
      storage: safeLocalStorage(),
      onOpenSkill: (skillId) => {
        // Navigate to teach mode with that skill
        proceedToTeach();
      },
      onOpenLesson: (lessonId) => {
        // Navigate to lesson select with that lesson highlighted
        proceedToLessons();
      }
    });
  }

  // Set Learn tab as active
  const landingNav = document.getElementById('gnav-landing-nav');
  if (landingNav) {
    // Clear active state from all tabs
    landingNav.querySelectorAll('.gnav-landing-link').forEach(tab => {
      tab.classList.remove('active');
      tab.removeAttribute('aria-current');
    });
    
    // Set Learn tab active
    const learnTab = document.getElementById('gnav-learn');
    if (learnTab) {
      learnTab.classList.add('active');
      learnTab.setAttribute('aria-current', 'page');
    }
  }

  updateGlobalNav();
  window.scrollTo(0, 0);
}

// ─── Lesson select screen ─────────────────────────────────────────────────────

// ─── Visual preview SVG generator for lesson cards ────────────────────────────

function generateLessonPreviewSVG(lessonId) {
  const svgs = {
    ddos_edge: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- DDoS: Traffic flood visualization -->
      <defs>
        <linearGradient id="ddos-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--critical)" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="var(--critical)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <!-- Traffic bars increasing -->
      <rect x="10" y="50" width="8" height="15" fill="var(--healthy)" opacity="0.6"/>
      <rect x="25" y="45" width="8" height="20" fill="var(--healthy)" opacity="0.7"/>
      <rect x="40" y="38" width="8" height="27" fill="var(--warning)" opacity="0.8"/>
      <rect x="55" y="28" width="8" height="37" fill="var(--warning)"/>
      <rect x="70" y="15" width="8" height="50" fill="var(--critical)"/>
      <rect x="85" y="8" width="8" height="57" fill="var(--critical)"/>
      <rect x="100" y="5" width="8" height="60" fill="var(--critical)"/>
      <!-- Network node under attack -->
      <circle cx="160" cy="40" r="12" fill="var(--panel2)" stroke="var(--critical)" stroke-width="2"/>
      <text x="160" y="45" text-anchor="middle" font-family="monospace" font-size="10" fill="var(--critical)" font-weight="700">GW</text>
      <!-- Attack arrows -->
      <path d="M 120 20 L 148 35" stroke="var(--critical)" stroke-width="1.5" opacity="0.7"/>
      <path d="M 120 35 L 148 38" stroke="var(--critical)" stroke-width="1.5" opacity="0.8"/>
      <path d="M 120 50 L 148 42" stroke="var(--critical)" stroke-width="1.5"/>
    </svg>`,
    
    db_slowdown: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- Database slowdown: Latency spike + CPU -->
      <!-- Latency chart climbing -->
      <polyline points="10,60 30,58 50,55 70,48 90,35 110,20 130,12 150,8 170,6" 
        fill="none" stroke="var(--critical)" stroke-width="2"/>
      <polyline points="10,60 30,58 50,55 70,48 90,35 110,20 130,12 150,8 170,6 170,65 10,65" 
        fill="url(#db-grad)" opacity="0.3"/>
      <defs>
        <linearGradient id="db-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--critical)" stop-opacity="0.4"/>
          <stop offset="100%" stop-color="var(--critical)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <!-- Database icon -->
      <rect x="175" y="25" width="20" height="8" rx="1" fill="var(--panel2)" stroke="var(--critical)" stroke-width="1.5"/>
      <rect x="175" y="35" width="20" height="8" rx="1" fill="var(--panel2)" stroke="var(--critical)" stroke-width="1.5"/>
      <rect x="175" y="45" width="20" height="8" rx="1" fill="var(--panel2)" stroke="var(--warning)" stroke-width="1.5"/>
    </svg>`,
    
    gpu_thermal: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- GPU thermal: Temperature gauge + GPU node -->
      <!-- Temperature bars -->
      <rect x="10" y="50" width="12" height="25" fill="var(--healthy)" opacity="0.6"/>
      <rect x="28" y="45" width="12" height="30" fill="var(--healthy)" opacity="0.7"/>
      <rect x="46" y="38" width="12" height="37" fill="var(--warning)" opacity="0.8"/>
      <rect x="64" y="28" width="12" height="47" fill="var(--warning)"/>
      <rect x="82" y="15" width="12" height="60" fill="var(--critical)"/>
      <rect x="100" y="8" width="12" height="67" fill="var(--critical)"/>
      <!-- GPU chip icon -->
      <rect x="135" y="25" width="30" height="30" rx="2" fill="var(--panel2)" stroke="var(--critical)" stroke-width="2"/>
      <rect x="140" y="30" width="6" height="6" fill="var(--critical)" opacity="0.6"/>
      <rect x="149" y="30" width="6" height="6" fill="var(--critical)" opacity="0.6"/>
      <rect x="158" y="30" width="6" height="6" fill="var(--critical)" opacity="0.6"/>
      <rect x="140" y="39" width="6" height="6" fill="var(--warning)" opacity="0.6"/>
      <rect x="149" y="39" width="6" height="6" fill="var(--warning)" opacity="0.6"/>
      <rect x="158" y="39" width="6" height="6" fill="var(--warning)" opacity="0.6"/>
      <rect x="140" y="48" width="6" height="6" fill="var(--warning)" opacity="0.4"/>
      <rect x="149" y="48" width="6" height="6" fill="var(--warning)" opacity="0.4"/>
      <rect x="158" y="48" width="6" height="6" fill="var(--warning)" opacity="0.4"/>
    </svg>`,
    
    internal_overload: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- Internal connection flood -->
      <!-- Gateway node -->
      <circle cx="50" cy="40" r="14" fill="var(--panel2)" stroke="var(--critical)" stroke-width="2"/>
      <text x="50" y="45" text-anchor="middle" font-family="monospace" font-size="10" fill="var(--critical)" font-weight="700">GW</text>
      <!-- Internal device -->
      <rect x="150" y="30" width="24" height="20" rx="2" fill="var(--panel2)" stroke="var(--warning)" stroke-width="1.5"/>
      <text x="162" y="43" text-anchor="middle" font-family="monospace" font-size="8" fill="var(--warning)" font-weight="700">PC</text>
      <!-- Connection flood lines -->
      <path d="M 64 35 Q 107 20 150 35" stroke="var(--critical)" stroke-width="1" opacity="0.6" fill="none"/>
      <path d="M 64 37 Q 107 25 150 37" stroke="var(--critical)" stroke-width="1" opacity="0.7" fill="none"/>
      <path d="M 64 40 Q 107 30 150 40" stroke="var(--critical)" stroke-width="1.5" opacity="0.8" fill="none"/>
      <path d="M 64 43 Q 107 35 150 43" stroke="var(--critical)" stroke-width="1.5" opacity="0.9" fill="none"/>
      <path d="M 64 45 Q 107 40 150 45" stroke="var(--critical)" stroke-width="1.5" fill="none"/>
    </svg>`,
    
    web_leak: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- Memory leak: Growing memory usage -->
      <!-- Memory bar climbing -->
      <rect x="20" y="55" width="15" height="20" fill="var(--healthy)" opacity="0.5"/>
      <rect x="40" y="48" width="15" height="27" fill="var(--healthy)" opacity="0.6"/>
      <rect x="60" y="40" width="15" height="35" fill="var(--warning)" opacity="0.7"/>
      <rect x="80" y="30" width="15" height="45" fill="var(--warning)" opacity="0.8"/>
      <rect x="100" y="18" width="15" height="57" fill="var(--critical)" opacity="0.9"/>
      <rect x="120" y="8" width="15" height="67" fill="var(--critical)"/>
      <!-- Server icon -->
      <rect x="155" y="25" width="30" height="30" rx="2" fill="var(--panel2)" stroke="var(--critical)" stroke-width="2"/>
      <line x1="158" y1="32" x2="182" y2="32" stroke="var(--critical)" stroke-width="1" opacity="0.6"/>
      <line x1="158" y1="40" x2="182" y2="40" stroke="var(--critical)" stroke-width="1" opacity="0.6"/>
      <line x1="158" y1="48" x2="182" y2="48" stroke="var(--critical)" stroke-width="1" opacity="0.6"/>
    </svg>`,
    
    loop_storm: `<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg">
      <!-- Loop/broadcast storm -->
      <!-- Switch node -->
      <rect x="85" y="30" width="30" height="20" rx="2" fill="var(--panel2)" stroke="var(--critical)" stroke-width="2"/>
      <text x="100" y="43" text-anchor="middle" font-family="monospace" font-size="9" fill="var(--critical)" font-weight="700">SW</text>
      <!-- Loop arrows creating circle -->
      <path d="M 70 30 Q 50 15 70 10 Q 90 5 100 15" stroke="var(--critical)" stroke-width="2" fill="none" opacity="0.8" marker-end="url(#arrow)"/>
      <path d="M 130 30 Q 150 15 130 10 Q 110 5 100 15" stroke="var(--critical)" stroke-width="2" fill="none" opacity="0.8"/>
      <path d="M 70 50 Q 50 65 70 70 Q 90 75 100 65" stroke="var(--critical)" stroke-width="2" fill="none" opacity="0.8"/>
      <path d="M 130 50 Q 150 65 130 70 Q 110 75 100 65" stroke="var(--critical)" stroke-width="2" fill="none" opacity="0.8" marker-end="url(#arrow2)"/>
      <!-- Broadcast wave effect -->
      <circle cx="100" cy="40" r="45" fill="none" stroke="var(--critical)" stroke-width="1" opacity="0.2"/>
      <circle cx="100" cy="40" r="35" fill="none" stroke="var(--critical)" stroke-width="1" opacity="0.3"/>
      <circle cx="100" cy="40" r="25" fill="none" stroke="var(--critical)" stroke-width="1" opacity="0.4"/>
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <polygon points="0 0, 6 3, 0 6" fill="var(--critical)"/>
        </marker>
        <marker id="arrow2" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <polygon points="0 0, 6 3, 0 6" fill="var(--critical)"/>
        </marker>
      </defs>
    </svg>`,
  };
  
  return svgs[lessonId] || svgs.ddos_edge;
}

async function renderLessonSelect() {
  const grid = document.getElementById('lesson-grid');
  const role = getCurrentRole();
  const npm = getStudentNPM();
  
  // Fetch attempt counts for student
  const attemptCounts = {};
  if (role === 'student' && npm) {
    for (const lesson of LESSONS) {
      try {
        const result = await api.getAttemptCount(npm, lesson.id);
        if (result.ok) {
          attemptCounts[lesson.id] = result;
        }
      } catch (err) {
        console.warn(`Failed to fetch attempt count for ${lesson.id}:`, err);
      }
    }
  }
  
  grid.innerHTML = LESSONS.map(l => {
    let attemptsHtml = '';
    if (role === 'student' && attemptCounts[l.id]) {
      const { attemptsUsed, attemptLimit } = attemptCounts[l.id];
      attemptsHtml = `<div class="lesson-card-attempts">Attempts: ${attemptsUsed}/${attemptLimit} used</div>`;
    }
    
    return `
    <div class="lesson-card" style="--accent:${l.accent}" data-lesson-id="${l.id}">
      <div class="lesson-card-header">
        <span class="lesson-diff diff-${l.difficulty.toLowerCase()}">${l.difficulty}</span>
        <span class="lesson-id">${l.id}</span>
      </div>
      <div class="lesson-card-title">${l.title}</div>
      <div class="lesson-card-focus">Focus device: ${l.focus}</div>
      <div class="lesson-card-preview">${generateLessonPreviewSVG(l.id)}</div>
      <div class="lesson-card-desc">${l.description}</div>
      ${attemptsHtml}
      <div class="lesson-card-foot">
        <div class="lesson-card-topo">${TOPOLOGIES[l.topology].name}</div>
        <div class="lesson-start-btn">Start Lesson →</div>
      </div>
    </div>
  `;
  }).join('');

  // Insert module links for lessons
  _addModuleLinks(grid, {
    cardSel: '.lesson-card',
    footSel: '.lesson-card-foot',
    idKey: 'lessonId',
    kind: 'lessons',
    returnTo: 'lessons',
    label: 'Recommended modules'
  });

  // Delegated click — arriving here means Quiz mode (user took "Take a scenario" path).
  // Go straight to login; no mode-select modal.
  grid.addEventListener('click', e => {
    if (e.target.closest('.module-link')) return;
    const card = e.target.closest('.lesson-card[data-lesson-id]');
    if (!card) return;
    pendingLessonId = card.dataset.lessonId;
    openModal('modal-login');
  });
}

// ─── Skill select screen (Teach mode entry) ───────────────────────────────────

// Icon mapping for each skill panel type
function getSkillIcon(targetPanel) {
  const icons = {
    topology: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="5" r="3" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="6" cy="17" r="3" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="18" cy="17" r="3" stroke="currentColor" stroke-width="1.5"/>
      <line x1="12" y1="8" x2="7.5" y2="14.5" stroke="currentColor" stroke-width="1.5"/>
      <line x1="12" y1="8" x2="16.5" y2="14.5" stroke="currentColor" stroke-width="1.5"/>
    </svg>`,
    charts: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <polyline points="3,18 7,12 11,15 15,8 19,11 23,5" stroke="currentColor" stroke-width="1.5" fill="none"/>
      <line x1="3" y1="21" x2="23" y2="21" stroke="currentColor" stroke-width="1.5"/>
    </svg>`,
    alerts: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" stroke-width="1.5"/>
      <line x1="12" y1="9" x2="12" y2="13" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="12" cy="17" r="0.5" fill="currentColor"/>
    </svg>`,
    packets: `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.5"/>
      <line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" stroke-width="1.5"/>
      <line x1="7" y1="14" x2="13" y2="14" stroke="currentColor" stroke-width="1.5"/>
      <line x1="7" y1="17" x2="10" y2="17" stroke="currentColor" stroke-width="1.5"/>
    </svg>`,
  };
  return icons[targetPanel] || icons.topology;
}

/**
 * _addModuleLinks — Helper to insert module links into cards.
 * @param {HTMLElement} grid — The grid container
 * @param {Object} opts — { cardSel, footSel, idKey, kind, returnTo, label }
 */
function _addModuleLinks(grid, { cardSel, footSel, idKey, kind, returnTo, label }) {
  const cards = grid.querySelectorAll(cardSel);
  cards.forEach(card => {
    const id = card.dataset[idKey];
    const mods = modulesPreparing(MODULES, kind, id);
    const node = renderModuleLinks(mods, { returnTo, label });
    if (node) {
      const footer = card.querySelector(footSel);
      if (footer) {
        card.insertBefore(node, footer);
      }
    }
  });
}

function renderSkillSelect() {
  const grid = document.getElementById('skill-grid');
  grid.innerHTML = SKILLS.map(s => {
    const lessonRefTags = s.lessonRefs && s.lessonRefs.length
      ? s.lessonRefs.map(ref => `<span class="skill-ref-tag">${ref}</span>`).join('')
      : '';
    
    return `
      <div class="skill-card" data-skill-id="${s.id}">
        ${completedSkills.has(s.id) ? '<span class="skill-card-done">✓ COMPLETE</span>' : ''}
        
        <div class="skill-card-header">
          <div class="skill-icon">${getSkillIcon(s.targetPanel)}</div>
          <div class="skill-panel-tag">${s.targetPanel}</div>
        </div>
        
        <h3 class="skill-card-title">${s.title}</h3>
        <p class="skill-card-desc">${s.body}</p>
        
        ${lessonRefTags
          ? `<div class="skill-refs">
               <div class="skill-refs-label">Used in</div>
               <div class="skill-refs-list">${lessonRefTags}</div>
             </div>`
          : ''}
        
        <div class="skill-card-footer">
          <button class="skill-practice-btn">Practice →</button>
        </div>
      </div>
    `;
  }).join('');

  // Insert module links for skills
  _addModuleLinks(grid, {
    cardSel: '.skill-card',
    footSel: '.skill-card-footer',
    idKey: 'skillId',
    kind: 'skills',
    returnTo: 'skills',
    label: 'Prepare with'
  });

  // Delegated click — launch simulation in Teach mode, then start self-check
  grid.addEventListener('click', e => {
    if (e.target.closest('.module-link')) return;
    const card = e.target.closest('.skill-card[data-skill-id]');
    if (!card) return;
    const skillId = card.dataset.skillId;
    const skill   = SKILLS.find(s => s.id === skillId);
    if (!skill) return;

    setStudentSession(null, null, null, 'teach');
    // Use the lesson whose incident best matches the skill's targetPanel.
    // topology/alerts/packets → ddos_edge (branch_office, vivid link/alert/packet signals)
    // charts → db_slowdown (chart signals — flat traffic, climbing CPU — are the key story)
    const lessonIdMap = {
      topology: 'ddos_edge',
      charts:   'db_slowdown',
      alerts:   'ddos_edge',
      packets:  'ddos_edge',
    };
    const lessonId = lessonIdMap[skill.targetPanel] || LESSONS[0].id;
    launchSimulation(lessonId);
    // Self-check is now triggered by the student clicking "🎯 Self-Check"
    // in the lesson bar, not automatically on simulation start.
    // Store the current skill so openSelfCheck() can find it.
    _pendingSkill = skill;
  });
}

// ─── Login Screen ─────────────────────────────────────────────────────────────

/**
 * openLandingLogin()
 * Opens the login modal from the landing page. After successful login,
 * the student is taken to Lesson Selection (Quiz path), not back to landing.
 * No lesson is pending, so pendingLessonId remains null.
 */
export function openLandingLogin() {
  pendingLessonId = null;  // No pending lesson — direct login from landing
  _postLoginAction = null;
  openModal('modal-login');
}

/**
 * openInstructorLogin()
 * Open the dedicated instructor login modal (separate from admin reset).
 * On successful login, navigates directly to the manage students screen.
 */
export function openInstructorLogin() {
  // Clear form
  ['instructor-username', 'instructor-password'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  _setFieldError('instructor-username-err', null);
  _setFieldError('instructor-password-err', null);
  _setFieldError('instructor-general-err', null);
  
  openModal('modal-instructor-login');
}

/**
 * submitInstructorLoginDirect()
 * Submit the instructor login form from the dedicated modal.
 * On success, store token and navigate to manage students.
 */
export async function submitInstructorLoginDirect() {
  const username = document.getElementById('instructor-username').value.trim();
  const password = document.getElementById('instructor-password').value;
  
  // Clear errors
  _setFieldError('instructor-username-err', null);
  _setFieldError('instructor-password-err', null);
  _setFieldError('instructor-general-err', null);
  
  // Validate
  if (!username) {
    _setFieldError('instructor-username-err', 'Username is required');
    return;
  }
  if (!password) {
    _setFieldError('instructor-password-err', 'Password is required');
    return;
  }
  
  // Show loading
  const btn = document.getElementById('instructor-submit-btn');
  btn.disabled = true;
  btn.textContent = 'Signing in...';
  
  try {
    const result = await api.loginInstructor(username, password);
    
    // Store token
    setInstructorToken(result.token);
    
    // Close modal
    closeModal('modal-instructor-login');
    
    // Navigate to manage students
    openManageStudents();
    
  } catch (err) {
    if (err.message === '401') {
      _setFieldError('instructor-general-err', 'Invalid credentials');
    } else {
      _setFieldError('instructor-general-err', 'Login failed. Please try again.');
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In →';
  }
}

/**
 * openMyResults()
 * Open the student results modal and fetch their results.
 */
export async function openMyResults() {
  const npm = getStudentNPM();
  if (!npm) return;
  
  openModal('modal-my-results');
  
  const content = document.getElementById('my-results-content');
  content.innerHTML = '<div style="text-align:center;color:var(--muted);padding:40px">Loading...</div>';
  
  try {
    const results = await api.fetchStudentResults(npm);
    
    if (!results || results.length === 0) {
      content.innerHTML = '<div style="text-align:center;color:var(--muted);padding:40px">No results yet. Complete a quiz to see your history here.</div>';
      return;
    }
    
    // Group by lesson
    const byLesson = {};
    results.forEach(r => {
      if (!byLesson[r.lesson_id]) byLesson[r.lesson_id] = [];
      byLesson[r.lesson_id].push(r);
    });
    
    // Render results
    const html = Object.entries(byLesson).map(([lessonId, attempts]) => {
      const lesson = LESSONS.find(l => l.id === lessonId);
      const lessonTitle = lesson ? lesson.title : lessonId;
      
      const attemptsHtml = attempts.map((r, i) => {
        const outcome = r.outcome === 'correct' ? '<span style="color:var(--healthy)">✓ Correct</span>' : '<span style="color:var(--critical)">✗ Incorrect</span>';
        const date = new Date(r.recorded_at).toLocaleString();
        return `<div style="font-size:12px;color:var(--muted);margin-bottom:4px">Attempt ${i+1}: ${outcome} · ${date}</div>`;
      }).join('');
      
      return `
        <div style="margin-bottom:20px;padding:12px;background:var(--panel);border:1px solid var(--border);border-radius:6px">
          <div style="font-weight:500;margin-bottom:8px">${lessonTitle}</div>
          ${attemptsHtml}
        </div>
      `;
    }).join('');
    
    content.innerHTML = html;
    
  } catch (err) {
    content.innerHTML = '<div style="text-align:center;color:var(--critical);padding:40px">Failed to load results</div>';
  }
}

/**
 * logoutStudent()
 * Log out the current student and refresh the navbar display.
 * Student remains on landing page.
 */
export function logoutStudent() {
  clearStudentSession();
  updateGlobalNav();
}

/**
 * logoutInstructor()
 * Log out the current instructor and refresh the navbar display.
 * Clears only the instructor token — does not touch any student session.
 * Instructor remains on landing page as guest.
 */
export function logoutInstructor() {
  clearInstructorToken();
  updateGlobalNav();
}

/**
 * logout()
 * Role-aware logout dispatcher. Calls logoutStudent() or logoutInstructor()
 * based on the current role. Used by the #gnav-logout-btn onclick handler.
 *
 * If a quiz simulation is active, shows a confirmation dialog first.
 * After logout, clears all UI state and returns to landing page.
 */
export function logout() {
  const role = getCurrentRole();
  const inSim = simState !== null;

  // Always confirm logout
  let confirmMessage = 'Log out of NetWatch?';
  if (inSim) {
    confirmMessage = 'Logging out ends this quiz. Your attempt is already counted.';
  }
  
  if (!confirm(confirmMessage)) {
    return; // Cancel - stay in session
  }

  // Stop simulation timers and close all UI elements
  stopSimTimers();
  simState = null;
  closeAllModals();
  document.getElementById('screen-manage-students').classList.add('hidden');
  document.body.classList.remove('quiz-mode');
  closeExplainPanel();
  
  // Clear the appropriate session based on role
  if (role === 'instructor') {
    logoutInstructor();
  } else {
    logoutStudent();
  }

  // Reset UI to landing state
  goToLanding();
  updateGlobalNav();
  updateSandboxVisibility();  // Task 29: update sandbox visibility after logout
  
  // Show logout confirmation
  showNotification('You have been logged out');
}

/**
 * showNotification()
 * Shows a brief notification message at the top of the screen.
 */
function showNotification(message) {
  const notification = document.createElement('div');
  notification.textContent = message;
  notification.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);background:var(--accent);color:#fff;padding:10px 20px;border-radius:4px;z-index:1000;transition:opacity 0.3s;opacity:1;';
  
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.opacity = '0';
    setTimeout(() => notification.remove(), 300);
  }, 2000);
}

export function submitLogin() {
  const npm      = document.getElementById('login-npm').value.trim();
  const password = document.getElementById('login-password').value;
  const result   = validateLoginForm(npm, password);

  _setLoginErrors(result.npmErr, result.passwordErr, null);
  if (!result.ok) return;

  // Show loading state
  const btn = document.getElementById('login-submit-btn');
  btn.disabled   = true;
  btn.textContent = 'Signing in…';

  api.login(npm, password).then(async res => {
    btn.disabled   = false;
    btn.textContent = 'Sign In →';
    if (res.ok) {
      const post = _postLoginAction;
      _postLoginAction = null;
      setStudentSession(res.token, res.name, npm, 'quiz', res.displayName);
      closeModal('modal-login');
      
      // Check if there's a pending quiz save from 401 during quiz
      if (window._pendingQuizSave) {
        const { lessonId, outcome, score, hintsUsed, wrongAnswers, resultEl, originalNpm } = window._pendingQuizSave;
        window._pendingQuizSave = null;
        
        // Verify NPM matches the original student
        if (npm !== originalNpm) {
          const errDiv = document.createElement('div');
          errDiv.style.cssText = 'margin-top:8px;font-size:11px;color:var(--red);';
          errDiv.textContent = `⚠ NPM mismatch: logged in as ${npm}, but quiz was started by ${originalNpm}. Result not saved.`;
          if (resultEl) resultEl.appendChild(errDiv);
          return;
        }
        
        // Retry saving the result with new token
        const retryRes = await api.recordResult(lessonId, outcome, hintsUsed, wrongAnswers, _currentAttemptId);
        if (retryRes.ok) {
          const successDiv = document.createElement('div');
          successDiv.style.cssText = 'margin-top:8px;font-size:11px;color:var(--green);';
          successDiv.textContent = '✓ Result saved successfully after re-login.';
          if (resultEl) resultEl.appendChild(successDiv);
          
          // Show best score
          if (retryRes.bestScore !== undefined && resultEl) {
            const bestDiv = document.createElement('div');
            bestDiv.style.cssText = 'margin-top:4px;font-size:11px;font-family:var(--font-mono);color:var(--muted);';
            bestDiv.textContent = `Your best: ${retryRes.bestScore} / 100`;
            resultEl.appendChild(bestDiv);
          }
        } else {
          const errDiv = document.createElement('div');
          errDiv.style.cssText = 'margin-top:8px;font-size:11px;color:var(--red);';
          errDiv.textContent = `⚠ Retry failed: ${retryRes.error}`;
          if (resultEl) resultEl.appendChild(errDiv);
        }
        return;
      }
      
      // Normal login flow: If pendingLessonId exists, start attempt gate for that lesson.
      // Otherwise, just go to Lesson Selection (direct login from landing).
      if (pendingLessonId) {
        _startAttemptGate(pendingLessonId);
      } else if (post) {
        post();
      } else {
        document.getElementById('screen-landing').classList.add('hidden');
        showLessonSelectScreen();
      }
    } else if (res.status === 401) {
      _setLoginErrors(null, null, 'Invalid NPM or password');
    } else {
      _setLoginErrors(null, null, 'Login could not be completed — please try again');
    }
  });
}

function _setLoginErrors(npmErr, passwordErr, generalErr) {
  _setFieldError('login-npm-err',      npmErr);
  _setFieldError('login-password-err', passwordErr);
  _setFieldError('login-general-err',  generalErr);
}

export function backFromLogin() {
  document.getElementById('login-npm').value      = '';
  document.getElementById('login-password').value = '';
  _setLoginErrors(null, null, null);
  closeModal('modal-login');
  
  if (_postLoginAction) { _postLoginAction = null; pendingLessonId = null; return; }
  
  // ALWAYS return to Lesson Selection, never to Landing.
  // If student came from Landing (no pendingLessonId), they expressed intent
  // to engage with lessons by clicking login, so Lesson Selection is the
  // appropriate destination.
  // If student came from Lesson Selection (with pendingLessonId), return there.
  document.getElementById('screen-landing').classList.add('hidden');
  showLessonSelectScreen();
  
  pendingLessonId = null;  // Clear pending state
}

// ─── Attempt Gate ─────────────────────────────────────────────────────────────

async function _startAttemptGate(lessonId) {
  const res = await api.startAttempt(lessonId);
  if (!res.ok) {
    _setLoginErrors(null, null, res.error || 'Could not start attempt — please try again');
    openModal('modal-login'); // re-show login with error
    return;
  }
  if (res.allowed) {
    _currentAttemptId = res.attemptId; // Store for later result submission
    launchSimulation(lessonId);
  } else {
    _showBlockedScreen(lessonId);
  }
}

async function _showBlockedScreen(lessonId) {
  const npm  = getStudentNPM();
  const name = getStudentName();
  document.getElementById('blocked-identity').textContent =
    `Name: ${name || '—'}  ·  NPM: ${npm || '—'}`;

  // Show prior best score and correct result if any
  let bestHtml = '';
  if (npm) {
    const r = await api.getResults(npm, lessonId);
    if (r.ok) {
      const correct = r.results.find(e => e.outcome === 'correct');
      if (correct) {
        const scoreLabel = r.bestScore > 0 ? ` · Best score: ${r.bestScore} / 100` : '';
        bestHtml = `<div style="margin-top:10px;font-size:12px;color:var(--green)">✔ Best result: Correct — recorded at ${correct.recorded_at}${scoreLabel}</div>`;
      }
    }
  }
  document.getElementById('blocked-best-result').innerHTML = bestHtml;

  document.getElementById('screen-select').classList.add('hidden');
  document.getElementById('app').classList.add('active');
  openModal('modal-blocked');
}

// ─── Simulation bootstrap ─────────────────────────────────────────────────────

function launchSimulation(lessonId) {
  const lesson = LESSONS.find(l => l.id === lessonId);
  if (!lesson) return;

  simState = createInitialState(lesson);
  const mode = getCurrentMode();

  // Apply mode class to body
  document.body.classList.toggle('quiz-mode', mode === 'quiz');

  // Topbar mode badge
  const badge = document.getElementById('topbar-mode-badge');
  badge.textContent = mode === 'teach' ? 'TEACH' : 'QUIZ';
  badge.className   = `mode-badge mode-badge-${mode}`;
  badge.classList.remove('hidden');
  document.getElementById('topbar-div-mode').style.display = '';

  // Welcome name (quiz only)
  const welcomeEl = document.getElementById('topbar-welcome');
  if (mode === 'quiz') {
    const name = formatWelcomeName(getStudentName());
    welcomeEl.textContent = `Welcome, ${name}`;
    welcomeEl.classList.remove('hidden');
  } else {
    welcomeEl.classList.add('hidden');
  }

  // Swap the Diagnose/Self-Check button based on mode.
  // In teach mode: clicking it opens the self-check (not a graded diagnosis).
  // In quiz mode:  clicking it opens the standard MCQ diagnosis modal.
  const diagBtn = document.getElementById('btn-diagnose');
  if (diagBtn) {
    if (mode === 'teach') {
      diagBtn.textContent = '🎯 Self-Check';
      diagBtn.onclick     = openSelfCheck;
    } else {
      diagBtn.textContent = '🩺 Diagnose';
      diagBtn.onclick     = openDiagnosis;
    }
  }

  // Lesson info
  document.getElementById('topbar-lesson-name').textContent = lesson.title;
  document.getElementById('lb-objective-text').textContent  = lesson.objective;
  document.getElementById('ov-topo-name').textContent        = simState.topo.name;
  document.getElementById('notes-area').value = '';
  document.getElementById('sim-override').value = 0;
  document.getElementById('d-override-val').textContent = 0;

  closeAllModals();
  closeExplainPanel();
  document.getElementById('screen-select').classList.add('hidden');
  document.getElementById('app').classList.add('active');

  pushLog(simState, 'info', `Lesson loaded: "${lesson.title}" — topology: ${simState.topo.name}. ${simState.topo.nodes.length} devices mapped.`);

  initCharts();
  renderTopologySVG(simState);
  renderAll();
  switchTab('overview');
  startClock();
  updateRunBadge();
  updateSelfCheckResumeBtn();   // clear resume indicator at launch (fresh state)
  updateGlobalNav();            // show mode badge + score slot in global nav
  updateSandboxVisibility();    // Task 29: gate sandbox based on mode and role

  // Populate compact account in topbar
  const topbarAccount = document.getElementById('topbar-account');
  const topbarAccountName = document.getElementById('topbar-account-name');
  const topbarRoleBadge = document.getElementById('topbar-role-badge');
  const role = getCurrentRole();
  
  if (role === 'guest') {
    topbarAccount.classList.add('hidden');
  } else {
    const name = role === 'instructor' ? 'Instructor' : getStudentName();
    topbarAccountName.textContent = name;
    
    if (role === 'instructor') {
      topbarRoleBadge.textContent = 'INSTRUCTOR';
      topbarRoleBadge.className = 'topbar-role-badge role-instructor';
      topbarRoleBadge.classList.remove('hidden');
    } else {
      topbarRoleBadge.textContent = 'STUDENT';
      topbarRoleBadge.className = 'topbar-role-badge role-student';
      topbarRoleBadge.classList.remove('hidden');
    }
    
    topbarAccount.classList.remove('hidden');
  }

  // Attach explain-panel listeners for Teach mode.
  // attachExplainListeners() is idempotent — safe to call on every teach launch.
  if (getCurrentMode() === 'teach') {
    attachExplainListeners();
  }
}

/**
 * exitSimulation()
 *
 * "Back" from a running (or stopped) simulation.
 * Cleans up timers, session state, and topbar, then returns the student
 * to the screen they came from:
 *   - Teach mode → Skill select screen  (showSkillSelectScreen)
 *   - Quiz mode (or any other/default)  → Lesson select screen (showLessonSelectScreen)
 *
 * Renamed from exitToLessons, which was misleading once Teach mode was added
 * as a first-class entry path with its own select screen.
 */
export function exitSimulation() {
  // Capture mode BEFORE clearStudentSession nulls it.
  const mode = getCurrentMode();

  teardownSelfCheck();   // cancel any in-progress self-check, detach listeners
  updateSelfCheckResumeBtn();   // clear resume button after teardown
  resetScTally();               // clear tally display
  updateGlobalNav();            // hide mode/score from nav (simState still non-null here — cleared below)
  stopSimTimers();
  simState        = null;
  pendingLessonId = null;
  _pendingSkill   = null;
  _currentAttemptId = null;
  packetFilter    = 'all';

  document.body.classList.remove('quiz-mode');
  document.getElementById('topbar-mode-badge').classList.add('hidden');
  document.getElementById('topbar-welcome').classList.add('hidden');
  document.getElementById('topbar-div-mode').style.display = 'none';
  closeExplainPanel();
  closeAllModals();
  document.getElementById('app').classList.remove('active');
  updateGlobalNav();   // simState is now null — hides mode/score from nav

  if (mode === 'teach') {
    showSkillSelectScreen();
  } else {
    showLessonSelectScreen();
  }
}

// ─── Simulation controls ──────────────────────────────────────────────────────

export function startSimulation() {
  if (!simState || simState.simRunning) return;
  simState.simRunning = true;
  updateRunBadge();
  pushLog(simState, 'ok', 'Simulation started. Telemetry feed live.');
  simTimer = setInterval(() => {
    tick(simState);
    renderAll();
  }, 1000);
}

export function resetSimulation() {
  stopSimTimers();
  if (simState) launchSimulation(simState.lesson.id);
}

function stopSimTimers() {
  if (simTimer)  { clearInterval(simTimer);  simTimer  = null; }
  if (clockTimer){ clearInterval(clockTimer); clockTimer = null; }
}

function updateRunBadge() {
  if (!simState) return;
  const badge   = document.getElementById('lb-run-badge');
  const text    = document.getElementById('lb-run-text');
  const startBtn = document.getElementById('btn-start-sim');
  if (simState.simRunning) {
    badge.classList.add('running');
    text.textContent      = 'Sim Running';
    startBtn.disabled     = true;
    startBtn.textContent  = '▶ Running…';
  } else {
    badge.classList.remove('running');
    text.textContent      = 'Sim Stopped';
    startBtn.disabled     = false;
    startBtn.textContent  = '▶ Start Simulation';
  }
}

function startClock() {
  const el = document.getElementById('clock');
  const fmt = () => new Date().toTimeString().slice(0, 8);
  el.textContent = fmt();
  clockTimer = setInterval(() => { el.textContent = fmt(); }, 1000);
}

// ─── Render all ───────────────────────────────────────────────────────────────

function renderAll() {
  if (!simState) return;
  renderStatBar(simState);
  updateCharts(simState);
  renderTopologyColors(simState);
  renderDeviceGrid(simState);
  renderDeviceTable();
  renderAlerts(simState);
  renderMetrics();
  renderPackets(simState, packetFilter);
  renderLogs(simState);
  updateTabAttention();  // Add Linux-style attention indicators
}

/**
 * updateTabAttention() — Add visual priority indicators to tabs based on state
 * Linux system monitor aesthetic: tabs with critical data get blinking [!] prefix
 */
function updateTabAttention() {
  if (!simState) return;

  // Count critical alerts and warnings
  const critAlerts = simState.alerts.filter(a => a.level === 'critical').length;
  const warnAlerts = simState.alerts.filter(a => a.level === 'warning').length;
  
  // Count critical/degraded nodes
  const critNodes = simState.topo.nodes.filter(n => n.health === 'critical' || n.health === 'offline').length;
  const warnNodes = simState.topo.nodes.filter(n => n.health === 'warning' || n.health === 'degraded').length;

  // Alerts tab — critical if any crit alerts exist
  const alertsTab = document.getElementById('tab-alerts');
  if (alertsTab) {
    alertsTab.classList.remove('attention');
    if (critAlerts > 0) alertsTab.classList.add('attention');
  }

  // Topology tab — attention if any critical nodes
  const topoTab = document.getElementById('tab-topology');
  if (topoTab) {
    topoTab.classList.remove('attention');
    if (critNodes > 0) topoTab.classList.add('attention');
  }

  // Devices tab — attention if multiple degraded devices
  const devicesTab = document.getElementById('tab-devices');
  if (devicesTab) {
    devicesTab.classList.remove('attention');
    if (critNodes > 1 || (critNodes === 1 && warnNodes > 2)) {
      devicesTab.classList.add('attention');
    }
  }

  // Packets tab — attention if anomalous packets exist
  const flaggedPackets = simState.packets.filter(p => p.flagged).length;
  const packetsTab = document.getElementById('tab-packets');
  if (packetsTab) {
    packetsTab.classList.remove('attention');
    if (flaggedPackets > 5) packetsTab.classList.add('attention');
  }
}

function switchTab(tab) {
  document.querySelectorAll('.nav-tab').forEach(t  => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  document.getElementById('tab-'  + tab).classList.add('active');
  document.getElementById('pane-' + tab).classList.add('active');
}

// ─── Device table (inline — reads simState) ───────────────────────────────────

function renderDeviceTable() {
  const body = document.getElementById('device-table-body');
  body.innerHTML = simState.topo.nodes.filter(n => !n.isExternal).map(n => {
    const type  = DEVICE_TYPES[n.type];
    const color = { healthy:'#10b981', warning:'#f59e0b', degraded:'#f59e0b', critical:'#ef4444', offline:'#9ca3af' }[n.health || 'healthy'];
    const extra = n.type === 'aicompute' ? `GPU ${n.cur.gpu.toFixed(0)}% · ${n.cur.temp.toFixed(0)}°C`
      : n.type === 'switch' ? `Traffic ${n.cur.traffic.toFixed(0)} Mbps · ${n.cur.temp.toFixed(0)}°C`
      : `Disk ${n.cur.disk.toFixed(0)}% · ${n.cur.temp.toFixed(0)}°C`;
    return `
      <tr data-node-id="${n.id}">
        <td class="font-mono">${n.label}</td>
        <td>${type.label}</td>
        <td><span class="status-badge s-${n.health || 'healthy'}"><span class="s-dot"></span>${(n.health||'healthy').toUpperCase()}</span></td>
        <td><span class="mini-bar"><span class="mini-bar-fill" style="width:${n.cur.cpu}%;background:${color}"></span></span> ${n.cur.cpu.toFixed(0)}%</td>
        <td>${n.cur.mem.toFixed(0)}%</td>
        <td class="font-mono" style="color:var(--muted2)">${extra}</td>
        <td style="color:var(--cyan);font-size:11px;">Inspect →</td>
      </tr>`;
  }).join('');
}

// ─── Metrics (inline) ─────────────────────────────────────────────────────────

function renderMetrics() {
  const links  = simState.topo.links;
  const avgLat = links.reduce((a, l) => a + l.cur.latency, 0) / links.length;
  const avgJit = links.reduce((a, l) => a + l.cur.jitter,  0) / links.length;
  const avgUtil= links.reduce((a, l) => a + l.cur.util,    0) / links.length;
  const avgLoss= links.reduce((a, l) => a + l.cur.loss,    0) / links.length;
  const hot    = [...links].sort((a, b) => b.cur.util - a.cur.util)[0];
  const hotA   = findNode(simState, hot.a);
  const hotB   = findNode(simState, hot.b);

  document.getElementById('m-pkt-in').textContent   = `${Math.round(20 + (simState.series.traffic.at(-1) || 0) * 1.4)} pps`;
  document.getElementById('m-pkt-out').textContent  = `${Math.round(15 + (simState.series.traffic.at(-1) || 0) * 1.1)} pps`;
  document.getElementById('m-pkt-loss').textContent = `${avgLoss.toFixed(2)}%`;
  document.getElementById('m-retrans').textContent  = `${Math.round(avgLoss * 12)} / min`;
  document.getElementById('m-lat').textContent      = `${avgLat.toFixed(0)} ms`;
  document.getElementById('m-jitter').textContent   = `${avgJit.toFixed(1)} ms`;
  document.getElementById('m-bwutil').textContent   = `${avgUtil.toFixed(0)}%`;
  document.getElementById('m-hotlink').textContent  = `${hotA.label} ↔ ${hotB.label}`;

  const dl = document.getElementById('metrics-device-list');
  dl.innerHTML = simState.topo.nodes.filter(n => !n.isExternal).map(n => `
    <div class="metric-row">
      <span class="metric-name">${n.label}</span>
      <span class="metric-val">cpu ${n.cur.cpu.toFixed(0)}% · mem ${n.cur.mem.toFixed(0)}% · traffic ${n.cur.traffic.toFixed(0)} Mbps</span>
    </div>`).join('');
}

// ─── Device detail modal ──────────────────────────────────────────────────────

function openDeviceDetail(id) {
  const n = findNode(simState, id);
  if (!n) return;
  const type = DEVICE_TYPES[n.type];
  document.getElementById('dd-title').textContent = n.label;
  document.getElementById('dd-sub').textContent   = `${type.label} · Status: ${(n.health || 'healthy').toUpperCase()}`;
  const rows = [
    ['CPU',         `${n.cur.cpu.toFixed(0)}%`],
    ['Memory',      `${n.cur.mem.toFixed(0)}%`],
    ['Traffic',     `${n.cur.traffic.toFixed(0)} Mbps`],
    ['Disk I/O',    `${n.cur.disk.toFixed(0)}%`],
    ['Temperature', `${n.cur.temp.toFixed(0)}°C`],
  ];
  if (n.type === 'aicompute') {
    rows.push(['GPU Utilization', `${n.cur.gpu.toFixed(0)}%`]);
    rows.push(['VRAM', `${n.cur.vram.toFixed(0)}%`]);
  }
  simState.topo.links.filter(l => l.a === n.id || l.b === n.id).forEach(l => {
    const other = findNode(simState, l.a === n.id ? l.b : l.a);
    rows.push([`Link → ${other.label}`, `${l.cur.latency.toFixed(0)}ms lat · ${l.cur.loss.toFixed(2)}% loss`]);
  });
  document.getElementById('dd-rows').innerHTML = rows.map(r =>
    `<div class="dd-row"><span>${r[0]}</span><span>${r[1]}</span></div>`
  ).join('');
  openModal('modal-device');
}

// ─── Hint modal ───────────────────────────────────────────────────────────────

export function openHint() {
  if (simState) simState.hintsUsed++;  // count every hint open as one hint used
  simState.hintIndex = 0;
  _renderHint();
  openModal('modal-hint');
  updateGlobalNav();   // refresh Quiz score in nav (hintsUsed changed)
}

export function nextHint() {
  // Req 1.7: in Quiz Mode only first hint is allowed
  if (getCurrentMode() === 'quiz') return;
  if (simState.hintIndex < simState.lesson.hints.length - 1) {
    simState.hintIndex++;
    simState.hintsUsed++;   // each Next Hint press is another hint used
  }
  _renderHint();
  updateGlobalNav();   // refresh Quiz score in nav
}

function _renderHint() {
  const hints  = simState.lesson.hints.slice(0, simState.hintIndex + 1);
  document.getElementById('hint-content').innerHTML =
    hints.map((h, i) => `<div class="hint-box"><b>Hint ${i+1}:</b> ${h}</div>`).join('');
  const nextBtn = document.querySelector('#modal-hint .btn-primary');
  if (nextBtn) {
    const atCap = getCurrentMode() === 'quiz' || simState.hintIndex >= simState.lesson.hints.length - 1;
    nextBtn.disabled    = atCap;
    nextBtn.textContent = atCap ? 'No More Hints' : 'Next Hint';
  }
}

// ─── Self-Check (Teach mode) ──────────────────────────────────────────────────

/**
 * openSelfCheck()
 * Called by the "🎯 Self-Check" button in the lesson bar (Teach mode only).
 * Starts (or resumes from the beginning) the self-check for the skill that
 * launched the current simulation.  No-op if no skill is pending.
 */
/**
 * openSelfCheck()
 * Called by the "🎯 Self-Check" button (Teach mode only).
 *
 * If a run is already in progress, this reopens the modal without resetting
 * progress (the Resume button in the lesson bar now also calls reopenSelfCheck
 * directly, but this guards the Self-Check button too).
 * Only starts a fresh run when no run is currently active.
 */
export function openSelfCheck() {
  if (!_pendingSkill) return;

  // If a run is already active, just reopen the modal — don't reset.
  if (isSelfCheckActive()) {
    reopenSelfCheck();
    return;
  }

  // No active run — start fresh.
  resetScTally();
  startSelfCheck(_pendingSkill, {
    onComplete: (completedSkillId) => {
      completedSkills.add(completedSkillId);
      updateSelfCheckResumeBtn();
      _renderScTally();
      renderSkillSelect();
    },
    onQuestionResult: (_skillId, _qId, correct) => {
      adjustScTally(correct ? SC_CORRECT : SC_WRONG);
      updateSelfCheckResumeBtn();
    },
  });
  updateSelfCheckResumeBtn();
}

// ─── Diagnosis modal (Quiz mode) ──────────────────────────────────────────────

export function openDiagnosis() {
  simState.diagSelected = null;
  document.getElementById('diag-question').textContent = simState.lesson.diagQuestion;
  document.getElementById('diag-options').innerHTML = simState.lesson.options.map(o => `
    <div class="diag-option" data-id="${o.id}">${o.text}</div>
  `).join('');
  document.getElementById('diag-result').className   = 'diag-result';
  document.getElementById('diag-result').textContent = '';
  document.getElementById('diag-submit-btn').disabled = false;
  openModal('modal-diagnosis');
}

export function pickDiagOption(id) {
  simState.diagSelected = id;
  document.querySelectorAll('.diag-option').forEach(el => {
    el.classList.toggle('picked', el.dataset.id === id);
  });
}

// Test-only seam for injecting simState in unit tests
export function _testSetSimState(state) { simState = state; }

export async function submitDiagnosis() {
  if (!simState.diagSelected) { alert('Pick an option first.'); return; }
  const opt      = simState.lesson.options.find(o => o.id === simState.diagSelected);
  const outcome  = opt.correct ? 'correct' : 'incorrect';
  const resultEl = document.getElementById('diag-result');

  document.querySelectorAll('.diag-option').forEach(el => {
    const o = simState.lesson.options.find(x => x.id === el.dataset.id);
    if (o.correct)                                 el.classList.add('correct');
    else if (el.dataset.id === simState.diagSelected) el.classList.add('wrong');
  });

  if (opt.correct) {
    resultEl.className = 'diag-result show ok';
    resultEl.innerHTML = `<b>Correct.</b> ${simState.lesson.explanation}`;
    document.getElementById('diag-submit-btn').disabled = true;
    pushLog(simState, 'ok', 'Diagnosis correct — lesson objective met.');
  } else {
    simState.wrongAnswers++;   // track wrong submissions for scoring
    resultEl.className = 'diag-result show no';
    resultEl.textContent = 'Not quite — that doesn\'t match the evidence. Re-check the dashboard, topology and packet evidence, or open a hint.';
    pushLog(simState, 'warn', 'Diagnosis attempt incorrect — investigation continues.');
    updateGlobalNav();   // refresh Quiz score in nav (wrongAnswers changed)
  }

  const mode = getCurrentMode();
  const npm  = getStudentNPM();
  const name = getStudentName();

  if (mode === 'quiz' && npm) {
    if (opt.correct) {
      // Compute score for this attempt
      const score = computeScore(simState.hintsUsed, simState.wrongAnswers);

      // Show student identity in result
      const identityDiv = document.createElement('div');
      identityDiv.style.cssText = 'margin-top:10px;font-size:11px;font-family:var(--font-mono);';
      identityDiv.style.color   = 'var(--green)';
      identityDiv.textContent   = `Student: ${name || '—'} · NPM: ${npm}`;
      resultEl.appendChild(identityDiv);

      // Show score for this attempt
      const scoreDiv = document.createElement('div');
      scoreDiv.id = 'diag-score-display';
      scoreDiv.style.cssText = 'margin-top:8px;font-size:12px;font-family:var(--font-mono);font-weight:700;';
      scoreDiv.style.color   = 'var(--green)';
      scoreDiv.textContent   = `Score this attempt: ${score} / 100`;
      resultEl.appendChild(scoreDiv);

      await recordQuizResult(simState.lesson.id, outcome, score,
        simState.hintsUsed, simState.wrongAnswers, resultEl);
    }
  } else if (mode === 'teach') {
    // Teach mode: show full explanation automatically and record anonymous progress
    recordTeachProgress(simState.lesson.id, opt.correct);
  }

  renderLogs(simState);
}

// ─── Result recording ─────────────────────────────────────────────────────────

// Feature: teach-quiz-mode, Property 10: Result records are append-only (enforced server-side)
async function recordQuizResult(lessonId, outcome, score, hintsUsed, wrongAnswers, resultEl) {
  if (getCurrentMode() !== 'quiz' || !getStudentNPM()) return;
  
  const originalNpm = getStudentNPM();
  const res = await api.recordResult(lessonId, outcome, hintsUsed, wrongAnswers, _currentAttemptId);
  
  // Handle 401 session expiry during quiz: prompt for in-place re-login
  if (!res.ok && res.sessionExpired) {
    // Show re-login prompt
    const errDiv = document.createElement('div');
    errDiv.style.cssText = 'margin-top:8px;font-size:11px;color:var(--orange);';
    errDiv.textContent = 'Session expired. Please log in again to save your result.';
    if (resultEl) resultEl.appendChild(errDiv);
    
    // Open login modal for re-authentication
    // Store the pending save so we can retry after successful login
    window._pendingQuizSave = { lessonId, outcome, score, hintsUsed, wrongAnswers, resultEl, originalNpm };
    openModal('modal-login');
    return;
  }
  
  if (!res.ok) {
    // Show inline error inside Diagnosis Modal
    const errDiv = document.createElement('div');
    errDiv.style.cssText = 'margin-top:8px;font-size:11px;color:var(--red);';
    errDiv.textContent   = `⚠ Result could not be saved: ${res.error}`;
    if (resultEl) resultEl.appendChild(errDiv);
    return;
  }
  // Show best score across all attempts if we got it back from the server
  if (res.bestScore !== undefined && resultEl) {
    const bestDiv = document.createElement('div');
    bestDiv.style.cssText = 'margin-top:4px;font-size:11px;font-family:var(--font-mono);color:var(--muted);';
    bestDiv.textContent   = `Your best: ${res.bestScore} / 100`;
    // Insert after score display if it exists, else append
    const scoreEl = resultEl.querySelector('#diag-score-display');
    if (scoreEl && scoreEl.nextSibling) {
      resultEl.insertBefore(bestDiv, scoreEl.nextSibling);
    } else {
      resultEl.appendChild(bestDiv);
    }
  }
}

// Feature: teach-quiz-mode, Property 7: Teach progress key never contains student identity
function recordTeachProgress(lessonId, correct) {
  if (getCurrentMode() !== 'teach') return;
  const key   = `nw_teach_${lessonId}`;  // key contains only lessonId — no NPM or name
  const entry = { lessonId, attempted: true, correct, lastTs: new Date().toISOString() };
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch (_) { /* silent — teach mode has no mandatory persistence */ }
}

// ─── Admin Reset ──────────────────────────────────────────────────────────────

// Track what action to perform after instructor authentication
let _pendingInstructorAction = null; // 'manage-students' | 'admin-reset' | null

export function openAdminReset() {
  _pendingInstructorAction = 'admin-reset';
  // Clear form fields
  ['ar-npm','ar-lesson'].forEach(id => { document.getElementById(id).value = ''; });
  ['ar-instructor-username','ar-instructor-password'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  ['ar-npm-err','ar-lesson-err','ar-general-err','ar-instructor-err'].forEach(id => {
    _setFieldError(id, null);
  });
  document.getElementById('ar-success').classList.add('hidden');
  document.getElementById('ar-success').innerHTML = '';

  // Set modal title/subtitle for admin reset
  document.getElementById('ar-modal-title').textContent = 'Admin Reset — Attempt Counter';
  document.getElementById('ar-modal-sub').textContent = 'Resets a student\'s attempt counter for one lesson. Does not touch recorded results.';

  // Show appropriate sub-form
  if (getInstructorToken()) {
    _showArResetForm();
  } else {
    _showArInstructorForm();
  }
  openModal('modal-admin-reset');
}

function _showArInstructorForm() {
  document.getElementById('ar-instructor-form').classList.remove('hidden');
  document.getElementById('ar-reset-form').classList.add('hidden');
}

function _showArResetForm() {
  document.getElementById('ar-instructor-form').classList.add('hidden');
  document.getElementById('ar-reset-form').classList.remove('hidden');
}

export function submitInstructorLogin() {
  const username = (document.getElementById('ar-instructor-username')?.value || '').trim();
  const password = document.getElementById('ar-instructor-password')?.value || '';
  if (!username || !password) {
    _setFieldError('ar-instructor-err', 'Username and password are required');
    return;
  }
  const btn = document.getElementById('ar-instructor-submit');
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }

  api.loginInstructor(username, password).then(res => {
    if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    if (res.ok) {
      setInstructorToken(res.token);
      _setFieldError('ar-instructor-err', null);
      
      // Handle pending action
      if (_pendingInstructorAction === 'manage-students') {
        _navigateToManageStudents();
      } else {
        // Default: show admin reset form
        _showArResetForm();
      }
    } else if (res.status === 401) {
      _setFieldError('ar-instructor-err', 'Invalid credentials');
    } else {
      _setFieldError('ar-instructor-err', 'Login could not be completed');
    }
  });
}

export function submitAdminReset() {
  const npm      = (document.getElementById('ar-npm')?.value    || '').trim();
  const lessonId = (document.getElementById('ar-lesson')?.value || '').trim();
  const v = validateAdminResetForm(npm, lessonId);

  _setFieldError('ar-npm-err',   v.npmErr);
  _setFieldError('ar-lesson-err', v.lessonIdErr);
  if (!v.ok) return;

  api.adminReset(npm, lessonId).then(res => {
    if (res.ok) {
      document.getElementById('ar-reset-form').classList.add('hidden');
      const el = document.getElementById('ar-success');
      el.innerHTML = `<div style="padding:14px;background:var(--green-dim);border:1px solid rgba(34,197,94,.3);border-radius:8px;color:#BBF7D0;font-size:12px;line-height:1.6;">
        <b>✔ Attempt counter reset.</b><br>
        NPM: <span style="font-family:var(--font-mono)">${npm}</span> — Lesson: <span style="font-family:var(--font-mono)">${lessonId}</span><br>
        The student may now attempt this lesson again. Their recorded results were not modified.
      </div>`;
      el.classList.remove('hidden');
    } else if (res.status === 403) {
      _setFieldError('ar-general-err', 'This action requires instructor authentication. Please sign in again.');
      clearInstructorToken();
      _showArInstructorForm();
    } else if (res.status === 404) {
      _setFieldError('ar-lesson-err', 'Lesson ID not recognised');
    } else {
      _setFieldError('ar-general-err', res.error || 'Reset could not be completed');
    }
  });
}

// ─── Sandbox drawer ───────────────────────────────────────────────────────────

export function toggleDrawer() { document.getElementById('settings-drawer').classList.toggle('open'); }

/**
 * updateSandboxVisibility()
 * Task 29: Sandbox gating based on mode and role.
 * - Visible in Teach Mode for everyone
 * - Visible in Quiz Mode for instructor only
 * - Hidden in Quiz Mode for guest and student
 */
export function updateSandboxVisibility() {
  const sandboxToggle = document.querySelector('.settings-toggle');
  const sandboxDrawer = document.getElementById('settings-drawer');
  
  if (!sandboxToggle || !sandboxDrawer) return;
  
  const mode = getCurrentMode();
  const role = getCurrentRole();
  
  // Determine visibility
  let visible = false;
  
  if (mode === 'teach') {
    // Teach Mode: visible for everyone
    visible = true;
  } else if (mode === 'quiz') {
    // Quiz Mode: visible only for instructor
    visible = (role === 'instructor');
  }
  
  // Apply visibility
  if (visible) {
    sandboxToggle.style.display = '';
  } else {
    sandboxToggle.style.display = 'none';
    // Also close drawer if it was open
    sandboxDrawer.classList.remove('open');
  }
}

export function setManualOverride(v) {
  if (simState) simState.manualOverride = v;
}

export function dismissAlertBanner() {
  document.getElementById('alert-banner').classList.add('hidden');
}

export function setPacketFilter(f, el) {
  packetFilter = f;
  document.querySelectorAll('#pane-packets .filter-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  if (simState) renderPackets(simState, packetFilter);
}

export function clearLog() {
  if (simState) { simState.logs = []; renderLogs(simState); }
}

export function saveNotes() { /* in-memory only */ }

// ─── Alert banner ─────────────────────────────────────────────────────────────

function showAlertBanner(text) {
  document.getElementById('alert-text').textContent = text;
  document.getElementById('alert-banner').classList.remove('hidden');
}

export function injectAlert(level) {
  if (!simState) return;
  const focus  = findNode(simState, simState.incident.focusDevice) || simState.topo.nodes[0];
  const titles = {
    critical: 'Manually injected critical test alert',
    warning:  'Manually injected warning test alert',
    info:     'Manually injected info test alert',
  };
  simState.alerts.unshift({ id: Date.now(), level, deviceId: focus.id, title: titles[level], detail: 'This alert was injected manually from the sandbox drawer.', ts: `+${simState.elapsed}s` });
  showAlertBanner(titles[level]);
  renderAll();
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function _setFieldError(elId, message) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

// ─── Manage Students (Instructor Only) ────────────────────────────────────────

/**
 * Show the Manage Students screen with instructor login check.
 */
export function openManageStudents() {
  _pendingInstructorAction = 'manage-students';
  
  // Check if instructor is logged in, if not show login modal first
  if (!getInstructorToken()) {
    // Set modal title/subtitle for manage students access
    document.getElementById('ar-modal-title').textContent = 'Instructor Access';
    document.getElementById('ar-modal-sub').textContent = 'Please sign in with your instructor credentials to access student management.';
    
    // Clear form
    ['ar-instructor-username','ar-instructor-password'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    _setFieldError('ar-instructor-err', null);
    
    _showArInstructorForm();
    openModal('modal-admin-reset');
    return;
  }

  // Already authenticated - go straight to manage students
  _navigateToManageStudents();
}

function _navigateToManageStudents() {
  // Guard: redirect to landing if no valid instructor token
  if (!getInstructorToken()) {
    goToLanding();
    return;
  }

  closeModal('modal-admin-reset');
  
  // Hide all other screens
  document.getElementById('screen-landing').classList.add('hidden');
  document.getElementById('screen-select').classList.add('hidden');
  document.getElementById('app').classList.remove('active');
  hideModulesScreen();
  
  // Show manage students screen
  document.getElementById('screen-manage-students').classList.remove('hidden');
  
  // Update global nav to show logout button
  updateGlobalNav();
  
  // Populate lesson reference (only once)
  _populateLessonReference();
  
  // Load student list
  refreshStudentList();
}

/**
 * Populate the lesson reference panel with all available lessons.
 * Called once when opening Manage Students screen.
 */
function _populateLessonReference() {
  const grid = document.getElementById('lesson-ref-grid');
  if (!grid || grid.dataset.populated === 'true') return;
  
  grid.innerHTML = LESSONS.map(lesson => `
    <div class="lesson-ref-card" onclick="copyLessonId('${lesson.id}')" title="Click to copy lesson ID">
      <div class="lesson-ref-id">
        <span>${lesson.id}</span>
        <span class="lesson-ref-difficulty diff-${lesson.difficulty.toLowerCase()}">${lesson.difficulty}</span>
      </div>
      <div class="lesson-ref-title-text">${lesson.title}</div>
      <div class="lesson-ref-desc">${lesson.description}</div>
      <div class="lesson-ref-copy-hint">💾 Click to copy ID</div>
    </div>
  `).join('');
  
  grid.dataset.populated = 'true';
}

/**
 * Toggle the lesson reference panel visibility.
 */
export function toggleLessonReference() {
  const panel = document.getElementById('lesson-reference-panel');
  const btn = document.getElementById('btn-toggle-lessons');
  
  if (panel.classList.contains('hidden')) {
    panel.classList.remove('hidden');
    if (btn) btn.textContent = '✕ Close Reference';
  } else {
    panel.classList.add('hidden');
    if (btn) btn.textContent = '📋 Quick Reference';
  }
}

/**
 * Copy lesson ID to clipboard and show feedback.
 */
export function copyLessonId(lessonId) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(lessonId).then(() => {
      // Visual feedback - find the clicked card
      const cards = document.querySelectorAll('.lesson-ref-card');
      cards.forEach(card => {
        if (card.textContent.includes(lessonId)) {
          const originalBg = card.style.background;
          card.style.background = 'var(--cyan-dim)';
          card.style.borderColor = 'var(--accent)';
          setTimeout(() => {
            card.style.background = originalBg;
            card.style.borderColor = '';
          }, 300);
        }
      });
    });
  } else {
    // Fallback
    const el = document.createElement('textarea');
    el.value = lessonId;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
}

/**
 * Parse bulk student input (Name-NPM format, one per line).
 * Returns { valid: [...], invalid: [...] }
 */
function parseBulkStudentInput(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const valid = [];
  const invalid = [];

  lines.forEach((line, idx) => {
    // Expected format: Name-NPM (single dash separator)
    const dashIndex = line.lastIndexOf('-');
    if (dashIndex === -1) {
      invalid.push({ line: idx + 1, text: line, error: 'Missing dash separator' });
      return;
    }

    let name = line.substring(0, dashIndex).trim();
    let npm = line.substring(dashIndex + 1).trim();

    // Strip double quote, single quote, and backtick from both values
    name = name.replace(/["'`]/g, '');
    npm = npm.replace(/["'`]/g, '');

    if (!npm) {
      invalid.push({ line: idx + 1, text: line, error: 'NPM is empty' });
      return;
    }

    valid.push({ name: name || npm, npm });
  });

  return { valid, invalid };
}

/**
 * Submit bulk student creation form.
 */
export async function submitBulkStudents() {
  const textarea = document.getElementById('bulk-student-input');
  const input = textarea.value.trim();

  if (!input) {
    document.getElementById('bulk-validation-errors').textContent = 'Please paste at least one student entry.';
    document.getElementById('bulk-validation-errors').style.display = 'block';
    return;
  }

  // Parse input
  const { valid, invalid } = parseBulkStudentInput(input);

  // Show validation errors for malformed lines
  if (invalid.length > 0) {
    const errorMsg = invalid.map(e => `Line ${e.line}: ${e.error} — "${e.text}"`).join('\n');
    document.getElementById('bulk-validation-errors').textContent = errorMsg;
    document.getElementById('bulk-validation-errors').style.display = 'block';
    return;
  }

  document.getElementById('bulk-validation-errors').style.display = 'none';

  // Submit to backend
  const btn = document.getElementById('btn-bulk-submit');
  btn.disabled = true;
  btn.textContent = 'Adding students…';

  const res = await api.bulkCreateStudents(valid);

  btn.disabled = false;
  btn.textContent = 'Add Students';

  if (!res.ok) {
    if (res.status === 403) {
      alert('Instructor authentication required. Please log in again.');
      clearInstructorToken();
      openManageStudents(); // Re-trigger login flow
      return;
    }
    alert(`Error: ${res.error || 'Bulk creation failed'}`);
    return;
  }

  // Display results
  displayBulkResults(res.results);
  
  // Clear textarea
  textarea.value = '';
  
  // Refresh student list
  refreshStudentList();
}

/**
 * Display bulk creation results in a formatted table.
 */
function displayBulkResults(results) {
  const container = document.getElementById('bulk-results');
  
  const created = results.filter(r => r.status === 'created');
  const duplicates = results.filter(r => r.status === 'duplicate');
  const invalids = results.filter(r => r.status === 'invalid');

  let html = '<div style="margin-top:24px">';

  // Created students - show passwords ONCE
  if (created.length > 0) {
    html += '<div style="background:var(--green-dim);border:1px solid var(--healthy);border-radius:6px;padding:20px;margin-bottom:16px">';
    html += '<div style="font-size:14px;font-weight:700;color:var(--healthy);margin-bottom:12px;font-family:var(--font-mono)">✓ Created ' + created.length + ' student(s)</div>';
    html += '<div style="font-size:12px;color:var(--text);margin-bottom:12px;line-height:1.6">⚠ <strong>Save these passwords now</strong> — they will not be shown again.</div>';
    html += '<button id="bulk-copy-all" class="btn btn-ghost" style="margin-bottom:12px">Copy all (NPM, name, password)</button>';
    html += '<table class="device-table" style="width:100%"><thead><tr><th>NPM</th><th>Name</th><th>Password</th><th></th></tr></thead><tbody>';
    
    created.forEach(s => {
      html += `<tr>
        <td style="font-family:var(--font-mono);color:var(--accent)">${s.npm}</td>
        <td>${s.name}</td>
        <td style="font-family:var(--font-mono);font-weight:700;color:var(--text);background:var(--panel2);padding:8px;border-radius:4px">${s.password}</td>
        <td><button class="btn btn-ghost" onclick="copyToClipboard('${s.password}', this)" style="font-size:10px;padding:4px 8px">Copy</button></td>
      </tr>`;
    });
    
    html += '</tbody></table></div>';
  }

  // Duplicates
  if (duplicates.length > 0) {
    html += '<div style="background:var(--amber-dim);border:1px solid var(--warning);border-radius:6px;padding:16px;margin-bottom:16px">';
    html += '<div style="font-size:13px;font-weight:700;color:var(--warning);margin-bottom:8px;font-family:var(--font-mono)">⚠ ' + duplicates.length + ' duplicate(s) skipped</div>';
    html += '<div style="font-size:11px;color:var(--text);font-family:var(--font-mono)">';
    duplicates.forEach(d => {
      html += `<div style="padding:4px 0">${d.npm} — ${d.name} (already exists)</div>`;
    });
    html += '</div></div>';
  }

  // Invalid entries
  if (invalids.length > 0) {
    html += '<div style="background:var(--red-dim);border:1px solid var(--critical);border-radius:6px;padding:16px">';
    html += '<div style="font-size:13px;font-weight:700;color:var(--critical);margin-bottom:8px;font-family:var(--font-mono)">✕ ' + invalids.length + ' invalid entr(ies)</div>';
    html += '<div style="font-size:11px;color:var(--text);font-family:var(--font-mono)">';
    invalids.forEach(i => {
      html += `<div style="padding:4px 0">${i.npm} — ${i.error}</div>`;
    });
    html += '</div></div>';
  }

  html += '</div>';

  container.innerHTML = html;
  container.style.display = 'block';
  
  // Attach "Copy all" button handler
  if (created.length > 0) {
    const copyAllBtn = document.getElementById('bulk-copy-all');
    if (copyAllBtn) {
      // Build tab-separated text
      const lines = ['NPM\tName\tPassword'];
      created.forEach(s => {
        lines.push(`${s.npm}\t${s.name}\t${s.password}`);
      });
      const text = lines.join('\n');
      
      copyAllBtn.addEventListener('click', () => {
        copyToClipboard(text, copyAllBtn);
      });
    }
  }
}

/**
 * Copy text to clipboard.
 * @param {string} text - Text to copy
 * @param {HTMLElement} [btn] - Optional button element for visual feedback
 */
export function copyToClipboard(text, btn) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => {
      // Visual feedback
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = '✓ Copied';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      }
    }).catch(() => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copy failed';
        setTimeout(() => { btn.textContent = orig; }, 2000);
      }
    });
  } else {
    // Fallback for older browsers or non-HTTPS contexts
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.readOnly = true;
    document.body.appendChild(el);
    el.focus();
    el.select();
    const success = document.execCommand('copy');
    document.body.removeChild(el);
    
    if (btn) {
      const orig = btn.textContent;
      if (success) {
        btn.textContent = '✓ Copied';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      } else {
        btn.textContent = 'Copy failed';
        setTimeout(() => { btn.textContent = orig; }, 2000);
      }
    }
  }
}

/**
 * Refresh and display the student list.
 */
export async function refreshStudentList() {
  const loading = document.getElementById('student-list-loading');
  const container = document.getElementById('student-list-container');
  const tbody = document.getElementById('student-list-tbody');
  const empty = document.getElementById('student-list-empty');

  loading.style.display = 'block';
  container.style.display = 'none';

  const res = await api.getAllStudents();

  loading.style.display = 'none';

  if (!res.ok) {
    if (res.status === 403) {
      alert('Instructor authentication required. Please log in again.');
      clearInstructorToken();
      goToLanding();
      return;
    }
    alert(`Error loading students: ${res.error || 'Unknown error'}`);
    return;
  }

  const students = res.students;

  if (students.length === 0) {
    empty.style.display = 'block';
    container.style.display = 'block';
    return;
  }

  empty.style.display = 'none';

  // Populate table with expandable rows showing per-lesson breakdown
  tbody.innerHTML = students.map(s => {
    const breakdown = s.lessonBreakdown || [];
    const totalAttempts = breakdown.reduce((sum, l) => sum + l.attemptsUsed, 0);
    
    // Calculate average ONLY for lessons with actual results (exclude attempts without completion)
    const lessonsWithScores = breakdown.filter(l => l.hasResults);
    const avgScore = lessonsWithScores.length > 0
      ? Math.round(lessonsWithScores.reduce((sum, l) => sum + l.bestScore, 0) / lessonsWithScores.length)
      : 0;
    
    const summary = breakdown.length > 0
      ? lessonsWithScores.length > 0
        ? `${lessonsWithScores.length} of ${breakdown.length} completed, avg score ${avgScore}`
        : `${breakdown.length} lesson(s) started, none completed yet`
      : 'No attempts yet';

    // Build per-lesson detail rows (hidden by default)
    const detailRows = breakdown.length > 0 ? breakdown.map(l => {
      // Show score or "Not completed" based on hasResults
      const scoreDisplay = l.hasResults
        ? `<span style="color:${l.bestScore > 0 ? 'var(--healthy)' : 'var(--muted)'};font-weight:500">${l.bestScore}</span>`
        : `<span style="color:var(--muted);font-style:italic">Not completed</span>`;
      
      // Disable reset button when attempts are already 0, with tooltip
      const resetDisabled = l.attemptsUsed === 0;
      const resetButton = resetDisabled
        ? `<button class="btn btn-ghost" disabled style="font-size:11px;padding:4px 8px;margin-left:auto;opacity:0.4;cursor:not-allowed" title="Already at 0 attempts (full attempts available)">Reset</button>`
        : `<button class="btn btn-ghost" onclick="resetStudentAttempts('${s.npm}', '${l.lessonId}')" style="font-size:11px;padding:4px 8px;margin-left:auto" title="Reset attempt counter to 0 (give full attempts)">Reset</button>`;
      
      return `
        <tr class="student-detail-row hidden" data-npm="${s.npm}">
          <td></td>
          <td colspan="5" style="padding-left:40px;padding-top:4px;padding-bottom:4px;background:var(--bg-accent);border-bottom:1px solid var(--border)">
            <div style="display:flex;gap:20px;align-items:center;font-size:12px">
              <span style="font-family:var(--font-mono);color:var(--accent);min-width:120px">${l.lessonId}</span>
              <span style="color:var(--muted)">Attempts: <span style="color:var(--text)">${l.attemptsUsed}</span></span>
              <span style="color:var(--muted)">Best Score: ${scoreDisplay}</span>
              ${resetButton}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '';

    return `
      <tr class="student-summary-row" data-npm="${s.npm}">
        <td onclick="event.stopPropagation()">
          <input type="checkbox" class="student-checkbox" data-npm="${s.npm}" onchange="updateStudentSelection()" style="cursor:pointer" aria-label="Select ${s.name}" />
        </td>
        <td onclick="toggleStudentDetails('${s.npm}')" style="cursor:pointer;font-family:var(--font-mono);color:var(--accent)">
          <span class="expand-icon" data-npm="${s.npm}" style="display:inline-block;margin-right:8px;transition:transform 0.2s;color:var(--muted)">▶</span>
          ${s.npm}
        </td>
        <td onclick="toggleStudentDetails('${s.npm}')" style="cursor:pointer">${s.name}</td>
        <td onclick="toggleStudentDetails('${s.npm}')" style="cursor:pointer;font-family:var(--font-mono);text-align:center">${totalAttempts}</td>
        <td onclick="toggleStudentDetails('${s.npm}')" style="cursor:pointer;font-size:12px;color:var(--muted)">${summary}</td>
        <td>
          <button class="btn btn-ghost" onclick="deleteSelectedStudents(['${s.npm}'])" style="font-size:11px;padding:5px 10px">
            Delete
          </button>
        </td>
      </tr>
      ${detailRows}
    `;
  }).join('');

  container.style.display = 'block';
  updateStudentSelection();
}

/**
 * Toggle the per-lesson detail rows for a student.
 */
export function toggleStudentDetails(npm) {
  const detailRows = document.querySelectorAll(`.student-detail-row[data-npm="${npm}"]`);
  const icon = document.querySelector(`.expand-icon[data-npm="${npm}"]`);
  
  detailRows.forEach(row => {
    row.classList.toggle('hidden');
  });
  
  if (icon) {
    const isExpanded = !detailRows[0]?.classList.contains('hidden');
    icon.style.transform = isExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
  }
}

/**
 * Update the selection state UI (selected count, bulk actions visibility).
 */
export function updateStudentSelection() {
  const checkboxes = document.querySelectorAll('.student-checkbox');
  const checked = Array.from(checkboxes).filter(cb => cb.checked);
  
  const bulkActions = document.getElementById('bulk-delete-actions');
  const selectedCount = document.getElementById('selected-count');
  const selectAllCheckbox = document.getElementById('select-all-students');
  
  if (selectedCount) {
    selectedCount.textContent = `${checked.length} selected`;
  }
  
  if (bulkActions) {
    bulkActions.style.display = checked.length > 0 ? 'block' : 'none';
  }
  
  if (selectAllCheckbox) {
    selectAllCheckbox.checked = checkboxes.length > 0 && checked.length === checkboxes.length;
    selectAllCheckbox.indeterminate = checked.length > 0 && checked.length < checkboxes.length;
  }
}

/**
 * Toggle select all students checkbox.
 */
export function toggleSelectAllStudents() {
  const selectAll = document.getElementById('select-all-students');
  const checkboxes = document.querySelectorAll('.student-checkbox');
  
  checkboxes.forEach(cb => {
    cb.checked = selectAll.checked;
  });
  
  updateStudentSelection();
}

/**
 * Clear all student selections.
 */
export function clearStudentSelection() {
  document.querySelectorAll('.student-checkbox').forEach(cb => cb.checked = false);
  const selectAll = document.getElementById('select-all-students');
  if (selectAll) selectAll.checked = false;
  updateStudentSelection();
}

/**
 * Delete selected students with double confirmation.
 * First confirmation shows detailed list with result counts.
 * Second confirmation requires typing DELETE.
 * 
 * @param {string[]} [npmsOverride] - Optional NPMs to delete (for single-delete button)
 */
export async function deleteSelectedStudents(npmsOverride = null) {
  let npmsToDelete;
  
  if (npmsOverride) {
    // Single student delete from row button
    npmsToDelete = npmsOverride;
  } else {
    // Bulk delete from checkboxes
    const checkboxes = document.querySelectorAll('.student-checkbox:checked');
    npmsToDelete = Array.from(checkboxes).map(cb => cb.dataset.npm);
  }
  
  if (npmsToDelete.length === 0) {
    alert('No students selected.');
    return;
  }
  
  // Fetch current student data to show detailed confirmation
  const res = await api.getAllStudents();
  if (!res.ok) {
    alert(`Error loading student data: ${res.error}`);
    return;
  }
  
  const studentsToDelete = res.students.filter(s => npmsToDelete.includes(s.npm));
  
  // Build detailed confirmation message
  let confirmMsg = `You are about to delete ${studentsToDelete.length} student(s):\n\n`;
  
  studentsToDelete.forEach(s => {
    const breakdown = s.lessonBreakdown || [];
    const resultsCount = breakdown.reduce((sum, l) => {
      // Each lesson with attempts likely has some results
      return sum + (l.attemptsUsed > 0 ? l.attemptsUsed : 0);
    }, 0);
    
    confirmMsg += `• ${s.name} (${s.npm})`;
    if (resultsCount > 0) {
      confirmMsg += ` — ⚠️  This will also delete ${resultsCount} attempt(s) and associated results`;
    }
    confirmMsg += '\n';
  });
  
  confirmMsg += '\n⚠️  THIS ACTION CANNOT BE UNDONE.\n\nDo you want to continue?';
  
  if (!confirm(confirmMsg)) {
    return;
  }
  
  // Second confirmation: require typing DELETE
  const confirmText = prompt(
    `FINAL CONFIRMATION\n\n` +
    `About to permanently delete ${studentsToDelete.length} student(s) and all their data.\n\n` +
    `Type "DELETE" (all caps) to confirm:`
  );
  
  if (confirmText !== 'DELETE') {
    alert('Deletion cancelled. Text did not match "DELETE".');
    return;
  }
  
  // Execute deletion
  const deleteRes = await api.deleteStudents(npmsToDelete);
  
  if (deleteRes.ok) {
    const summary = deleteRes.deleted.map(d => 
      `${d.name} (${d.npm}): ${d.resultsDeleted} results, ${d.attemptsDeleted} attempts`
    ).join('\n');
    
    alert(
      `✓ Successfully deleted ${deleteRes.deleted.length} student(s)\n\n` +
      `Details:\n${summary}`
    );
    
    clearStudentSelection();
    refreshStudentList();
  } else {
    alert(`Error: ${deleteRes.error || 'Deletion failed'}`);
  }
}

/**
 * Reset attempts for a student on a specific lesson.
 * If called from per-lesson detail row, lessonId is provided.
 * If called from old context, prompts for lessonId (backward compatibility).
 */
export async function resetStudentAttempts(npm, lessonId = null) {
  if (!lessonId) {
    lessonId = prompt(`Enter lesson ID to reset attempts for NPM ${npm}:`);
  }
  if (!lessonId) return;

  const confirmed = confirm(`Reset attempt counter for ${npm} on lesson ${lessonId}?`);
  if (!confirmed) return;

  const res = await api.adminReset(npm, lessonId.trim());

  if (res.ok) {
    alert(`✓ Attempt counter reset for ${npm} on lesson ${lessonId}\nPrevious count: ${res.priorCount}`);
    refreshStudentList();
  } else {
    alert(`Error: ${res.error || 'Reset failed'}`);
  }
}

/**
 * Open the bulk reset lesson picker modal.
 * Shows lesson dropdown and preview of affected students.
 */
export async function openBulkResetPicker() {
  const checkboxes = document.querySelectorAll('.student-checkbox:checked');
  const selectedNpms = Array.from(checkboxes).map(cb => cb.dataset.npm);
  
  if (selectedNpms.length === 0) {
    alert('No students selected.');
    return;
  }
  
  // Fetch current student data for preview
  const res = await api.getAllStudents();
  if (!res.ok) {
    alert(`Error loading student data: ${res.error}`);
    return;
  }
  
  const selectedStudents = res.students.filter(s => selectedNpms.includes(s.npm));
  
  // Store selected data for later use
  window._bulkResetSelection = { npms: selectedNpms, students: selectedStudents };
  
  // Update modal count
  document.getElementById('bulk-reset-count').textContent = selectedNpms.length;
  
  // Populate lesson dropdown
  const lessonSelect = document.getElementById('bulk-reset-lesson-select');
  lessonSelect.innerHTML = '<option value="">— Choose a lesson —</option>' +
    LESSONS.map(l => `<option value="${l.id}">${l.name} (${l.id})</option>`).join('');
  
  // Clear previous selection
  lessonSelect.value = '';
  document.getElementById('bulk-reset-preview').classList.add('hidden');
  document.getElementById('bulk-reset-confirm-btn').disabled = true;
  
  // Add change listener to show preview when lesson is selected
  lessonSelect.onchange = updateBulkResetPreview;
  
  openModal('modal-bulk-reset-picker');
}

/**
 * Update the bulk reset preview when a lesson is selected.
 */
export function updateBulkResetPreview() {
  const lessonSelect = document.getElementById('bulk-reset-lesson-select');
  const selectedLessonId = lessonSelect.value;
  const preview = document.getElementById('bulk-reset-preview');
  const studentList = document.getElementById('bulk-reset-student-list');
  const confirmBtn = document.getElementById('bulk-reset-confirm-btn');
  
  if (!selectedLessonId) {
    preview.classList.add('hidden');
    confirmBtn.disabled = true;
    return;
  }
  
  const { students } = window._bulkResetSelection || {};
  if (!students) return;
  
  // Build preview list showing current attempt counts for this lesson
  studentList.innerHTML = students.map(s => {
    const lessonData = (s.lessonBreakdown || []).find(l => l.lessonId === selectedLessonId);
    const currentAttempts = lessonData ? lessonData.attemptsUsed : 0;
    
    return `
      <div style="padding:4px 0;border-bottom:1px solid var(--border-subtle)">
        <span style="color:var(--accent)">${s.npm}</span>
        <span style="color:var(--muted)"> — </span>
        <span>${s.name}</span>
        <span style="color:var(--muted);margin-left:8px">(${currentAttempts} attempt${currentAttempts !== 1 ? 's' : ''})</span>
      </div>
    `;
  }).join('');
  
  preview.classList.remove('hidden');
  confirmBtn.disabled = false;
}

/**
 * Confirm and execute bulk reset for the selected lesson and students.
 */
export async function confirmBulkReset() {
  const lessonSelect = document.getElementById('bulk-reset-lesson-select');
  const selectedLessonId = lessonSelect.value;
  
  if (!selectedLessonId) {
    alert('Please select a lesson.');
    return;
  }
  
  const { npms, students } = window._bulkResetSelection || {};
  if (!npms || npms.length === 0) {
    alert('No students selected.');
    return;
  }
  
  const lessonName = LESSONS.find(l => l.id === selectedLessonId)?.name || selectedLessonId;
  
  // Confirmation
  const confirmed = confirm(
    `Reset attempt counters for ${npms.length} student(s) on "${lessonName}"?\n\n` +
    `This will reset their attempt counters to 0 for this lesson only. ` +
    `Past results will be preserved.`
  );
  
  if (!confirmed) return;
  
  // Execute bulk reset
  const res = await api.bulkResetAttempts(npms, selectedLessonId);
  
  if (res.ok) {
    const resetCount = res.results.filter(r => r.status === 'reset').length;
    const skippedCount = res.results.filter(r => r.status === 'skipped').length;
    
    let message = `✓ ${res.message}\n\n`;
    
    // Show details
    res.results.forEach(r => {
      if (r.status === 'reset') {
        message += `• ${r.name} (${r.npm}): ${r.priorCount} → 0 attempts\n`;
      } else {
        message += `• ${r.npm}: Skipped (${r.reason})\n`;
      }
    });
    
    alert(message);
    
    // Close modal and refresh list
    closeModal('modal-bulk-reset-picker');
    clearStudentSelection();
    refreshStudentList();
  } else {
    alert(`Error: ${res.error || 'Bulk reset failed'}`);
  }
}


// ─── Global event wiring ──────────────────────────────────────────────────────

// Expose functions needed by inline HTML event attributes
// (kept here so index.html has no inline scripts)
// Export for test introspection — lets tests assert listener attachment state
// without needing DOM access.
export function isExplainListenersAttached() { return _explainListenersAttached; }
export function resetExplainListenersFlag()  { _explainListenersAttached = false; }

function initSnapshotHover() {

  const root = document.getElementById('screen-landing');

  if (!root) return;

  const reduce = typeof window.matchMedia === 'function'

    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let ready = false;

  let current = null;

  const lastRun = {};

  setTimeout(() => { ready = true; }, 3000); // never replay during the intro

  const members = g => root.querySelectorAll('[data-snap="' + g + '"]');

  function restart(el) {

    if (getComputedStyle(el).animationName === 'none') return;

    el.classList.add('snap-fast');

    el.style.animation = 'none';

    void el.getBoundingClientRect();

    el.style.animation = '';

  }

  function countUp(el) {

    if (typeof requestAnimationFrame !== 'function') return;

    if (!el.dataset.final) el.dataset.final = el.textContent;

    const finalText = el.dataset.final;

    const m = /^(\D*)(\d+(?:\.\d+)?)(.*)$/.exec(finalText);

    if (!m) return;

    const target = parseFloat(m[2]);

    const decimals = (m[2].split('.')[1] || '').length;

    const start = performance.now();

    const token = String(start);

    el.dataset.token = token;

    function step(now) {

      if (el.dataset.token !== token) return;

      const t = Math.min(1, (now - start) / 600);

      const eased = 1 - Math.pow(1 - t, 3);

      el.textContent = m[1] + (target * eased).toFixed(decimals) + m[3];

      if (t < 1) requestAnimationFrame(step);

      else el.textContent = finalText;

    }

    requestAnimationFrame(step);

  }

  function activate(g) {

    members(g).forEach(el => el.classList.add('snap-hl'));

    if (reduce || !ready) return;

    const now = performance.now();

    if (now - (lastRun[g] || 0) < 1000) return;

    lastRun[g] = now;

    members(g).forEach(el => {

      restart(el);

      el.querySelectorAll('[data-count]').forEach(countUp);

    });

  }

  function deactivate(g) {

    members(g).forEach(el => el.classList.remove('snap-hl'));

  }

  root.addEventListener('pointerover', e => {

    if (e.pointerType && e.pointerType !== 'mouse') return;

    const hit = e.target.closest ? e.target.closest('[data-snap]') : null;

    const g = hit ? hit.dataset.snap : null;

    if (g === current) return;

    if (current) deactivate(current);

    current = g;

    if (g) activate(g);

  });

  root.addEventListener('pointerleave', () => {

    if (current) deactivate(current);

    current = null;

  });

  const topo = root.querySelector ? root.querySelector('.lp-snapshot-topo') : null;
  if (topo) {
    const sync = () => {
      const hidden = document.hidden || root.classList.contains('hidden');
      topo.classList.toggle('snap-paused', hidden);
    };
    document.addEventListener('visibilitychange', sync);
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
    sync();
  }

}

if (typeof window !== 'undefined') {
  Object.assign(window, {
    // Nav
    exitSimulation, switchTab,
    // Landing
    proceedToLessons, proceedToTeach, goToLanding, openModules, openLandingLogin, openAssessments, logoutStudent, logoutInstructor, logout,
    // Sim controls
    startSimulation, resetSimulation,
    // Login
    submitLogin, backFromLogin,
    // Diagnosis (Quiz mode only)
    openDiagnosis, pickDiagOption, submitDiagnosis,
    // Hint
    openHint, nextHint,
    // Self-check (Teach mode only)
    openSelfCheck, selfCheckNext, selfCheckSkip, skipSelfCheck,
    minimizeSelfCheck, reopenSelfCheck,
    // Admin reset
    openAdminReset, submitInstructorLogin, submitAdminReset,
    // Manage Students
    openManageStudents, submitBulkStudents, refreshStudentList, resetStudentAttempts, copyToClipboard,
    toggleLessonReference, copyLessonId,
    toggleStudentDetails, updateStudentSelection, toggleSelectAllStudents, 
    clearStudentSelection, deleteSelectedStudents,
    // Explain panel
    closeExplainPanel,
    // Sandbox
    toggleDrawer, setManualOverride, dismissAlertBanner,
    setPacketFilter, clearLog, saveNotes, injectAlert,
    // Modal close
    closeModal,
    // Theme
    toggleTheme,
    // Exit confirmation gate
    handleLogoClick, handleBackNav, confirmExit, cancelExit,
    // Scoring tally (exposed for test introspection only — not used from HTML)
    getScTally, resetScTally, adjustScTally,
    // Global nav update (exposed for test introspection)
    updateGlobalNav,
  });
}

// Delegated event listeners ─────────────────────────────────────────────────────

// ─── Explain-panel listeners (Teach mode only) ────────────────────────────────
// Extracted so they can be attached conditionally and only once per session.
// The guard flag prevents double-attachment if a student goes Teach → back →
// Teach again in the same page session.
let _explainListenersAttached = false;

function attachExplainListeners() {
  if (_explainListenersAttached) return;
  _explainListenersAttached = true;

  // Stat bar
  document.getElementById('stat-bar').addEventListener('click', e => {
    const sc = e.target.closest('.sc[data-metric-key]');
    if (sc) showExplainPanel('metric:' + sc.dataset.metricKey);
  });

  // Topology SVG — teach mode shows explain panel; otherwise opens device detail
  document.getElementById('topo-svg').addEventListener('click', e => {
    const g = e.target.closest('.topo-node[data-node-id]');
    if (!g) return;
    const nodeId = g.dataset.nodeId;
    if (getCurrentMode() === 'teach') {
      showExplainPanel(g.dataset.explainKey || ('device:' + (findNode(simState, nodeId)?.type || '')));
    } else {
      if (simState) openDeviceDetail(nodeId);
    }
  });

  // Alert list
  document.getElementById('alert-list').addEventListener('click', e => {
    const item = e.target.closest('.alert-item[data-level]');
    if (item) showExplainPanel('alert:' + item.dataset.level);
  });

  // Packet table
  document.getElementById('packet-table-body').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-proto]');
    if (tr) showExplainPanel('proto:' + tr.dataset.proto);
  });

  // Chart panels (Overview tab)
  document.getElementById('pane-overview').addEventListener('click', e => {
    const panel = e.target.closest('.chart-panel[data-metric-key]');
    if (panel) showExplainPanel('metric:' + panel.dataset.metricKey);
  });

  // Metrics tab rows
  document.getElementById('pane-metrics').addEventListener('click', e => {
    const row = e.target.closest('.metric-row[data-metric-key]');
    if (row) showExplainPanel('metric:' + row.dataset.metricKey);
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
  // ── Theme initialisation ────────────────────────────────────────────────
  // The inline <script> in <head> already set the class to prevent flash.
  // Re-apply here to sync the toggle button labels and ensure the class
  // matches localStorage (handles edge case where the inline script ran
  // before localStorage was readable, or a stale sessionStorage value).
  const savedTheme = (typeof localStorage !== 'undefined' && localStorage.getItem(THEME_KEY)) || 'light';
  applyTheme(savedTheme);

  // ── Initial screen routing ────────────────────────────────────────────────
  // Always show the landing screen on fresh page load.
  // Clear any stale sessionStorage flag to ensure clean state after server restarts.
  sessionStorage.removeItem('nw_intro_seen');
  document.getElementById('screen-landing').classList.remove('hidden');
  document.getElementById('screen-select').classList.add('hidden');

  // Initialise global nav — now that screen-landing is visible, isLanding will be true
  updateGlobalNav();

  // Populate both grids up front so clicking either mode feels instant.
  // renderLessonSelect targets #lesson-grid (Quiz path); renderSkillSelect
  // targets #skill-grid (Teach path). proceedToLessons/proceedToTeach on the
  // landing page determine which grid is shown.
  renderLessonSelect();
  renderSkillSelect();

  // Module link click handlers for skill-grid and lesson-grid
  ['skill-grid', 'lesson-grid'].forEach(id => document.getElementById(id).addEventListener('click', e => {
    const b = e.target.closest('.module-link');
    if (b) openModule(b.dataset.moduleId, b.dataset.return);
  }));

  // Escape closes explain panel — only when the panel is actually visible (Req 3.6)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const panel = document.getElementById('explain-panel');
      if (panel && !panel.classList.contains('hidden')) closeExplainPanel();
    }
  });

  // Device grid — in teach mode show explain panel; otherwise open device detail
  document.getElementById('ov-device-grid').addEventListener('click', e => {
    const card = e.target.closest('.dm-card[data-node-id]');
    if (!card) return;
    if (getCurrentMode() === 'teach' && card.dataset.explainKey) {
      showExplainPanel(card.dataset.explainKey);
    } else {
      openDeviceDetail(card.dataset.nodeId);
    }
  });

  // Device table — open device detail (mode-independent)
  document.getElementById('device-table-body').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-node-id]');
    if (tr) openDeviceDetail(tr.dataset.nodeId);
  });

  // Diagnosis options — delegated (Quiz mode; no-op in Teach because the
  // submit button is hidden by CSS when mode !== quiz)
  document.getElementById('diag-options').addEventListener('click', e => {
    const opt = e.target.closest('.diag-option[data-id]');
    if (opt) pickDiagOption(opt.dataset.id);
  });

  initSnapshotHover();
}); // end DOMContentLoaded
} // end typeof document guard

// ─── Expose functions for inline onclick/onchange handlers ────────────────────
// ES6 modules keep exports scoped; inline HTML event attributes require globals.
// Attach all functions used in onclick/onchange to window object.
if (typeof window !== 'undefined') {
  // Theme & Navigation
  window.applyTheme = applyTheme;
  window.toggleTheme = toggleTheme;
  window.handleLogoClick = handleLogoClick;
  window.handleBackNav = handleBackNav;
  window.goToLanding = goToLanding;
  window.proceedToLessons = proceedToLessons;
  window.proceedToTeach = proceedToTeach;
  window.openModules = openModules;
  window.openModule = openModule;
  
  // Auth & Login
  window.openLandingLogin = openLandingLogin;
  window.openInstructorLogin = openInstructorLogin;
  window.submitInstructorLoginDirect = submitInstructorLoginDirect;
  window.openMyResults = openMyResults;
  window.openLeaderboard = openLeaderboard;
  window.openAssessments = openAssessments;
  window.closeLeaderboard = closeLeaderboard;
  window.openDisplayNameModal = openDisplayNameModal;
  window.closeDisplayNameModal = closeDisplayNameModal;
  window.saveDisplayName = saveDisplayName;
  window.logoutStudent = logoutStudent;
  window.logoutInstructor = logoutInstructor;
  window.logout = logout;
  window.submitLogin = submitLogin;
  window.backFromLogin = backFromLogin;
  
  // Simulation Controls
  window.startSimulation = startSimulation;
  window.resetSimulation = resetSimulation;
  window.exitSimulation = exitSimulation;
  window.openHint = openHint;
  window.nextHint = nextHint;
  window.openDiagnosis = openDiagnosis;
  window.pickDiagOption = pickDiagOption;
  window.submitDiagnosis = submitDiagnosis;
  
  // Self-Check (from self-check.js, need to import and expose)
  window.openSelfCheck = openSelfCheck;
  
  // Tabs & UI
  window.switchTab = switchTab;
  window.toggleDrawer = toggleDrawer;
  window.dismissAlertBanner = dismissAlertBanner;
  window.setPacketFilter = setPacketFilter;
  window.clearLog = clearLog;
  window.injectAlert = injectAlert;
  window.setManualOverride = setManualOverride;
  window.openDeviceDetail = openDeviceDetail;
  
  // Explain Panel
  window.showExplainPanel = showExplainPanel;
  window.closeExplainPanel = closeExplainPanel;
  
  // Modals
  window.openModal = openModal;
  window.closeModal = closeModal;
  
  // Admin & Manage Students
  window.openManageStudents = openManageStudents;
  window.openAdminReset = openAdminReset;
  window.submitInstructorLogin = submitInstructorLogin;
  window.submitAdminReset = submitAdminReset;
  window.submitBulkStudents = submitBulkStudents;
  window.toggleLessonReference = toggleLessonReference;
  window.copyLessonId = copyLessonId;
  window.refreshStudentList = refreshStudentList;
  window.resetStudentAttempts = resetStudentAttempts;
  window.toggleStudentDetails = toggleStudentDetails;
  window.updateStudentSelection = updateStudentSelection;
  window.toggleSelectAllStudents = toggleSelectAllStudents;
  window.clearStudentSelection = clearStudentSelection;
  window.deleteSelectedStudents = deleteSelectedStudents;
  window.openBulkResetPicker = openBulkResetPicker;
  window.updateBulkResetPreview = updateBulkResetPreview;
  window.confirmBulkReset = confirmBulkReset;
  
  // Exit confirmation
  window.confirmExit = confirmExit;
  window.cancelExit = cancelExit;
}

