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

export const MODULES = [];

export const GLOSSARY = {};
