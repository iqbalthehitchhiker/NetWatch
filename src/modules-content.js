/**
 * Learning Modules Content
 * 
 * This module exports the complete module content and glossary for NetWatch's
 * learning path. Content is pure data, enforced by tests, with no DOM or runtime logic.
 * 
 * SCHEMA
 * ======
 * 
 * MODULES: Array<Module>
 * ----------------------
 * Each module is an object with:
 * 
 * - id: string (unique, kebab-case, e.g. 'm0-how-netwatch-works')
 * - title: string
 * - summary: string (one sentence)
 * - estimatedMinutes: number (3-10)
 * - goal: string (starts with "By the end you will be able to")
 * - prepares: { skills: string[], lessons: string[] } (references to existing skill/lesson IDs)
 * - sections: Array<Section> (content blocks, see below)
 * - takeaways: string[] (2-5 items)
 * - quiz: Array<Question> (3-5 questions, see below)
 * 
 * Section Types:
 * - { type: 'h', text: string }
 * - { type: 'p', text: string } (may contain {{term:id}} for glossary links)
 * - { type: 'list', items: string[], ordered?: boolean }
 * - { type: 'callout', text: string }
 * - { type: 'figure', src: string, alt: string, caption: string, credit?: Credit }
 * 
 * Credit (for third-party figures only):
 * { tool: string, version: string, url: string, capturedOn: string }
 * 
 * Question:
 * - id: string (unique within module)
 * - tier: 'recall' | 'reading' | 'synthesis'
 * - prompt: string
 * - evidence?: { type: 'text' | 'figure', text?: string, src?: string, alt?: string }
 * - options: Array<{ id: string, text: string, note: string }>
 * - correctIndex: number (0-based index into options)
 * 
 * GLOSSARY: { [termId: string]: GlossaryEntry }
 * ---------------------------------------------
 * Each entry:
 * - term: string (the term as it appears)
 * - short: string (brief definition)
 * - moduleId: string (reference to the module that defines this term)
 * 
 * VALIDATION
 * ==========
 * Content is validated by tests/modules-content.test.js:
 * - Unique module and question IDs
 * - All references resolve (skills, lessons, glossary terms, module IDs)
 * - Quiz shape (3-5 questions, at least one above recall, correctIndex in range, notes on all options)
 * - Figure files exist with alt text
 * - Every credited tool appears in ATTRIBUTIONS.md
 * - estimatedMinutes 3-10
 * - 2-5 takeaways
 * - Learning goal starts with "By the end you will be able to"
 */

export const MODULES = [
  {
    id: 'm0-how-netwatch-works',
    title: 'How NetWatch Works',
    summary: 'A tour of the simulation screen, and the difference between Teach Mode and Quiz Mode.',
    estimatedMinutes: 5,
    goal: 'By the end you will be able to find your way around a NetWatch simulation and explain the difference between Teach Mode and Quiz Mode.',
    prepares: {
      skills: ['read_topology', 'read_charts', 'read_alerts', 'read_packets'],
      lessons: ['ddos_edge'],
    },
    sections: [
      { type: 'h', text: 'Two ways to use NetWatch' },
      { type: 'p', text: 'NetWatch runs a pretend network and then makes something go wrong, such as a slowdown or an outage. That is called an incident. Your job is to read the evidence and work out what caused it. Each incident is packaged as a lesson.' },
      { type: 'figure',
        src: '/public/modules/m0-how-netwatch-works/landing-buttons.png',
        alt: 'The two home page buttons: Start learning, with the note "No login required. Click any element for context", and Take the quiz, with the note "Login required. Scored. 3 attempts per lesson".',
        caption: 'The two paths on the home page.' },
      { type: 'p', text: 'Start learning is Teach Mode. It needs no account and explains things when you click them. Take the quiz is Quiz Mode. It needs a student login, it is scored, and you get 3 attempts per lesson.' },

      { type: 'h', text: 'Starting a simulation' },
      { type: 'p', text: 'In Teach Mode you pick a skill card, such as Reading the Topology Map, and press Practice. A simulation opens. In Quiz Mode you log in and pick a lesson card.' },
      { type: 'p', text: 'Press Start Simulation to begin. The status changes to Sim Running, and the incident starts to unfold on a clock.' },

      { type: 'h', text: 'The simulation screen' },
      { type: 'figure',
        src: '/public/modules/m0-how-netwatch-works/sim-screen-annotated.png',
        alt: 'A NetWatch simulation in Teach Mode with five numbered areas: 1 top bar, 2 lesson bar, 3 stat bar, 4 tabs, 5 side panel.',
        caption: 'Every simulation has the same five areas.' },
      { type: 'list', ordered: true, items: [
        'Top bar: the lesson name, a TEACH or QUIZ badge, a clock, and a Back button.',
        'Lesson bar: the run status, the objective (what you are trying to find out), and the controls: Start Simulation, Reset, Hint, and Self-Check or Diagnose.',
        'Stat bar: six summary numbers (see below).',
        'Tabs: seven different views of the same incident.',
        'Side panel: appears in Teach Mode when you click something, and explains it.',
      ] },

      { type: 'h', text: 'The six numbers at the top' },
      { type: 'figure',
        src: '/public/modules/m0-how-netwatch-works/stat-bar-and-tabs.png',
        alt: 'The row of six stat cards (Devices Healthy, Active Alerts, Avg Latency, Avg CPU, Pkt Loss, Sim Time) above the row of seven tabs.',
        caption: 'The stat bar, with the tabs underneath.' },
      { type: 'list', items: [
        'Devices Healthy: how many devices are healthy out of the total.',
        'Active Alerts: how many alerts have fired, and how many are Critical or Warning.',
        'Avg Latency: the average delay for a signal to travel across the network and back.',
        'Avg CPU: the average load on the devices\' processors.',
        'Pkt Loss: the share of data packets that never arrive.',
        'Sim Time: how long the incident has been running.',
      ] },

      { type: 'h', text: 'The seven tabs' },
      { type: 'p', text: 'Each tab is a different view of the same incident. You will usually need more than one to find the cause.' },
      { type: 'list', items: [
        'Overview: a summary, with small charts of traffic, CPU and latency.',
        'Topology: a map of the devices and the links between them, coloured by health.',
        'Devices: a card for each device.',
        'Alerts: a timeline of alerts with their severity. The number beside the tab counts active alerts.',
        'Metrics: live charts of the measurements.',
        'Packets: simulated captures of the data moving across the network.',
        'History & Logs: how things changed over time, and messages from the devices.',
      ] },

      { type: 'h', text: 'Teach Mode: click to learn' },
      { type: 'p', text: 'In Teach Mode, click a device on the Topology tab, an alert, a stat card, or a packet row. A panel opens on the right and explains what the thing is and why it matters when diagnosing. It explains in general; it does not give away the answer to the incident.' },
      { type: 'figure',
        src: '/public/modules/m0-how-netwatch-works/explain-panel.png',
        alt: 'The side panel titled Critical Alert, explaining that a device or link has crossed a threshold causing active service degradation.',
        caption: 'Clicking an alert opens an explanation panel.' },

      { type: 'h', text: 'Self-Check' },
      { type: 'p', text: 'In Teach Mode the button in the lesson bar is Self-Check. It asks a few quick questions about what you have just seen, moving from remembering, to reading the evidence, to putting it together. It is for practice: nothing is graded and you can skip it. Some questions ask you to click something in the simulation.' },
      { type: 'figure',
        src: '/public/modules/m0-how-netwatch-works/self-check.png',
        alt: 'A Self-Check question card labelled Recall 1/3, with four answer options and a Next Question button.',
        caption: 'A Self-Check question.' },

      { type: 'h', text: 'Hints' },
      { type: 'p', text: 'The Hint button works in both modes. In Teach Mode you can keep asking for the next hint. In Quiz Mode you only get the first hint, and it costs points.' },

      { type: 'h', text: 'Quiz Mode: the scored version' },
      { type: 'p', text: 'In Quiz Mode you log in, the explanation panels are hidden, and the lesson bar shows Diagnose instead of Self-Check. When you think you know the cause, you press Diagnose and choose the root cause from a list.' },
      { type: 'p', text: 'You start with 100 points. Each hint costs 10 points and each wrong diagnosis costs 20. You get 3 attempts per lesson, and an attempt is counted as soon as the simulation loads.' },
      { type: 'callout', text: 'There is no pause in Quiz Mode. If you leave the simulation, refresh, or close the tab, that attempt is used up and no result is saved. Practise in Teach Mode first.' },

      { type: 'h', text: 'Where to go next' },
      { type: 'p', text: 'When you are ready to try a simulation, go back to the home page and press Start learning.' },
    ],
    takeaways: [
      'Start learning (Teach Mode) needs no login and explains things when you click them. Take the quiz (Quiz Mode) needs a login and is scored.',
      'Every simulation has the same layout: a top bar, a lesson bar, six stat cards and seven tabs.',
      'In Teach Mode, click anything to open an explanation. In Quiz Mode the explanations are hidden.',
      'Self-Check is practice. Diagnose is the scored answer.',
      'In Quiz Mode, hints cost points, and leaving a simulation uses up an attempt.',
    ],
    quiz: [
      {
        id: 'm0-q1', tier: 'recall',
        prompt: 'A classmate wants to try NetWatch right now without using an account. Which should they choose?',
        options: [
          { id: 'a', text: 'Start learning', note: 'Correct. Teach Mode needs no login and explains things when you click them.' },
          { id: 'b', text: 'Take the quiz', note: 'Quiz Mode needs a student login, because it records scores and counts attempts.' },
          { id: 'c', text: 'Either one, since neither needs a login', note: 'Only Teach Mode is open. Quiz Mode requires a student login.' },
          { id: 'd', text: 'Neither, an instructor has to unlock it first', note: 'Instructors manage accounts for Quiz Mode only. Teach Mode is open to everyone.' },
        ],
        correctIndex: 0,
      },
      {
        id: 'm0-q2', tier: 'recall',
        prompt: 'You are in Teach Mode and click an alert. A panel opens on the right. What does it do?',
        options: [
          { id: 'a', text: 'It submits your diagnosis', note: 'Diagnosing happens in Quiz Mode, with the Diagnose button.' },
          { id: 'b', text: 'It explains what the alert is and why it matters', note: 'Correct. The panel describes the clicked element in general terms to help you read the evidence.' },
          { id: 'c', text: 'It tells you the root cause of the incident', note: 'The panel explains what things are. Finding the cause is your job.' },
          { id: 'd', text: 'It removes the alert from the list', note: 'The panel is read-only. It does not change the simulation.' },
        ],
        correctIndex: 1,
      },
      {
        id: 'm0-q3', tier: 'reading',
        prompt: 'A few seconds into a lesson the stat bar shows the values below. What is the best next step?',
        evidence: { type: 'text', text: 'Devices Healthy: 5/6 (Investigate degraded devices)\nActive Alerts: 1 (1 Crit / 0 Warn)\nAvg Latency: 39 ms (Stable)' },
        options: [
          { id: 'a', text: 'Conclude the network is fine, because latency is stable', note: 'An average can hide one bad device. 5/6 healthy and a critical alert mean something is wrong.' },
          { id: 'b', text: 'Open the Alerts tab and read the critical alert to find which device it names', note: 'Correct. The card says to investigate degraded devices, and the alert tells you where to start.' },
          { id: 'c', text: 'Press Reset', note: 'Reset restarts the lesson, so you would lose the evidence that has built up.' },
          { id: 'd', text: 'Wait until the incident ends before looking', note: 'The incident keeps going while you wait. The evidence is most useful as it appears.' },
        ],
        correctIndex: 1,
      },
      {
        id: 'm0-q4', tier: 'synthesis',
        prompt: 'In Quiz Mode you start a lesson, open one hint, then close the browser tab to look something up. What is true when you come back?',
        options: [
          { id: 'a', text: 'The simulation is still running and you can pick up where you left off', note: 'There is no pause or resume. A closed simulation is gone.' },
          { id: 'b', text: 'That attempt is used up and no result was saved', note: 'Correct. An attempt is counted when the simulation loads, and leaving before you diagnose records nothing.' },
          { id: 'c', text: 'The attempt is cancelled and does not count against your three', note: 'It does count. Attempts are counted at the start, not when you submit.' },
          { id: 'd', text: 'You lose all your attempts for that lesson', note: 'Only that one attempt is used up. You keep the rest.' },
        ],
        correctIndex: 1,
      },
    ],
  },
];

export const GLOSSARY = {};
