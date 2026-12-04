/**
 * tests/modules-content.test.js
 *
 * Tests the modules content data contract (Requirement 8.2).
 * Validates module structure, references, quiz shape, and attributions.
 */

import { describe, it, expect } from 'vitest';
import { MODULES, GLOSSARY } from '../src/modules-content.js';
import { SKILLS, LESSONS } from '../src/lessons.js';
import { existsSync, statSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { validateModule } from './helpers/validate-module.js';

// ─── Real MODULES Validation ──────────────────────────────────────────────────

describe('MODULES — validation with validateModule', () => {
  const skillIds = SKILLS.map(s => s.id);
  const lessonIds = LESSONS.map(l => l.id);
  const termIds = Object.keys(GLOSSARY);
  const attributionsPath = resolve('ATTRIBUTIONS.md');
  const attributionsText = existsSync(attributionsPath) 
    ? readFileSync(attributionsPath, 'utf-8')
    : '';
  
  const ctx = {
    skillIds,
    lessonIds,
    termIds,
    attributionsText,
    fileExists: (path) => existsSync(resolve(path)),
    fileSize: (path) => {
      try {
        return statSync(resolve(path)).size;
      } catch {
        return 0;
      }
    },
  };

  it('has unique module IDs', () => {
    const ids = MODULES.map(m => m.id);
    const duplicates = ids.filter((id, idx) => ids.indexOf(id) !== idx);
    expect(duplicates, `Duplicate module IDs: ${duplicates.join(', ')}`).toHaveLength(0);
  });

  it('MODULES.length is >= 1', () => {
    expect(MODULES.length).toBeGreaterThanOrEqual(1);
  });

  it('MODULES[0].id === "m0-how-netwatch-works"', () => {
    expect(MODULES[0].id).toBe('m0-how-netwatch-works');
  });

  it('every GLOSSARY.moduleId reference resolves', () => {
    const moduleIds = MODULES.map(m => m.id);
    const missing = [];
    
    for (const [termId, entry] of Object.entries(GLOSSARY)) {
      if (!moduleIds.includes(entry.moduleId)) {
        missing.push(`term:${termId} -> module:${entry.moduleId}`);
      }
    }
    
    expect(missing, `Broken glossary module references:\n${missing.join('\n')}`).toHaveLength(0);
  });

  for (const module of MODULES) {
    it(`validates module: ${module.id}`, () => {
      const errors = validateModule(module, ctx);
      expect(errors, `Validation errors:\n${errors.join('\n')}`).toEqual([]);
    });
  }
});

// ─── Fixture-Based Validation Tests ───────────────────────────────────────────

describe('validateModule — fixtures', () => {
  const baseCtx = {
    skillIds: ['skill1'],
    lessonIds: ['lesson1'],
    termIds: ['term1'],
    attributionsText: '| Tool | Version |\n|------|--------|\n| TestTool | 1.0 |',
    fileExists: () => true,
    fileSize: () => 100 * 1024, // 100 KB
  };

  it('accepts a valid module', () => {
    const valid = {
      id: 'test-valid',
      title: 'Valid Module',
      summary: 'A valid test module.',
      estimatedMinutes: 5,
      goal: 'By the end you will be able to test modules.',
      prepares: { skills: ['skill1'], lessons: ['lesson1'] },
      sections: [
        { type: 'h', text: 'Heading' },
        { type: 'p', text: 'Text with {{term:term1}}' },
        { type: 'list', items: ['Item 1', 'Item 2'] },
      ],
      takeaways: ['Takeaway 1', 'Takeaway 2'],
      quiz: [
        {
          id: 'q1',
          tier: 'recall',
          prompt: 'Question 1',
          options: [
            { id: 'a', text: 'Option A', note: 'Note A' },
            { id: 'b', text: 'Option B', note: 'Note B' },
          ],
          correctIndex: 0,
        },
        {
          id: 'q2',
          tier: 'reading',
          prompt: 'Question 2',
          options: [
            { id: 'a', text: 'Option A', note: 'Note A' },
            { id: 'b', text: 'Option B', note: 'Note B' },
          ],
          correctIndex: 1,
        },
        {
          id: 'q3',
          tier: 'synthesis',
          prompt: 'Question 3',
          options: [
            { id: 'a', text: 'Option A', note: 'Note A' },
            { id: 'b', text: 'Option B', note: 'Note B' },
          ],
          correctIndex: 0,
        },
      ],
    };
    
    const errors = validateModule(valid, baseCtx);
    expect(errors).toEqual([]);
  });

  it('rejects module with wrong goal format', () => {
    const invalid = { ...createMinimalModule(), goal: 'Learn things' };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('By the end you will be able to'))).toBe(true);
  });

  it('rejects module with estimatedMinutes < 3', () => {
    const invalid = { ...createMinimalModule(), estimatedMinutes: 2 };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('estimatedMinutes'))).toBe(true);
  });

  it('rejects module with estimatedMinutes > 10', () => {
    const invalid = { ...createMinimalModule(), estimatedMinutes: 15 };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('estimatedMinutes'))).toBe(true);
  });

  it('rejects module with < 2 takeaways', () => {
    const invalid = { ...createMinimalModule(), takeaways: ['One'] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('2-5 takeaways'))).toBe(true);
  });

  it('rejects module with > 5 takeaways', () => {
    const invalid = { ...createMinimalModule(), takeaways: ['1', '2', '3', '4', '5', '6'] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('2-5 takeaways'))).toBe(true);
  });

  it('rejects quiz with < 3 questions', () => {
    const invalid = { ...createMinimalModule(), quiz: [createQuestion('q1', 'recall'), createQuestion('q2', 'reading')] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('3-5 questions'))).toBe(true);
  });

  it('rejects quiz with > 5 questions', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        createQuestion('q1', 'recall'),
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
        createQuestion('q4', 'recall'),
        createQuestion('q5', 'recall'),
        createQuestion('q6', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('3-5 questions'))).toBe(true);
  });

  it('rejects quiz with no reading/synthesis questions', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        createQuestion('q1', 'recall'),
        createQuestion('q2', 'recall'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('reading or synthesis'))).toBe(true);
  });

  it('rejects question with invalid tier', () => {
    const invalid = { ...createMinimalModule(), quiz: [{ ...createQuestion('q1', 'invalid'), tier: 'invalid' }, createQuestion('q2', 'reading'), createQuestion('q3', 'recall')] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('invalid tier'))).toBe(true);
  });

  it('rejects question with duplicate id', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        createQuestion('q1', 'recall'),
        createQuestion('q1', 'reading'),
        createQuestion('q2', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('Duplicate question id'))).toBe(true);
  });

  it('rejects question with empty prompt', () => {
    const invalid = { ...createMinimalModule(), quiz: [{ ...createQuestion('q1', 'recall'), prompt: '' }, createQuestion('q2', 'reading'), createQuestion('q3', 'recall')] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('empty prompt'))).toBe(true);
  });

  it('rejects question with < 2 options', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        { ...createQuestion('q1', 'recall'), options: [{ id: 'a', text: 'A', note: 'N' }] },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('at least 2 options'))).toBe(true);
  });

  it('rejects option with duplicate id', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        {
          ...createQuestion('q1', 'recall'),
          options: [
            { id: 'a', text: 'A', note: 'N' },
            { id: 'a', text: 'B', note: 'M' },
          ],
        },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('duplicate option id'))).toBe(true);
  });

  it('rejects option with empty note', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        {
          ...createQuestion('q1', 'recall'),
          options: [
            { id: 'a', text: 'A', note: '' },
            { id: 'b', text: 'B', note: 'N' },
          ],
        },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('empty note'))).toBe(true);
  });

  it('rejects correctIndex out of range', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        { ...createQuestion('q1', 'recall'), correctIndex: 5 },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('out of range'))).toBe(true);
  });

  it('rejects section with invalid type', () => {
    const invalid = { ...createMinimalModule(), sections: [{ type: 'invalid', text: 'Text' }] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('invalid type'))).toBe(true);
  });

  it('rejects list without items array', () => {
    const invalid = { ...createMinimalModule(), sections: [{ type: 'list' }] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('must have items array'))).toBe(true);
  });

  it('rejects figure with non-/public/modules/ src', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{ type: 'figure', src: 'http://example.com/img.png', alt: 'Alt', caption: 'Caption' }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('must start with /public/modules/'))).toBe(true);
  });

  it('rejects figure with missing file', () => {
    const ctx = { ...baseCtx, fileExists: () => false };
    const invalid = {
      ...createMinimalModule(),
      sections: [{ type: 'figure', src: '/public/modules/test/img.png', alt: 'Alt', caption: 'Caption' }],
    };
    const errors = validateModule(invalid, ctx);
    expect(errors.some(e => e.includes('does not exist'))).toBe(true);
  });

  it('rejects figure > 300 KB', () => {
    const ctx = { ...baseCtx, fileSize: () => 400 * 1024 };
    const invalid = {
      ...createMinimalModule(),
      sections: [{ type: 'figure', src: '/public/modules/test/img.png', alt: 'Alt', caption: 'Caption' }],
    };
    const errors = validateModule(invalid, ctx);
    expect(errors.some(e => e.includes('too large'))).toBe(true);
  });

  it('rejects figure without alt', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{ type: 'figure', src: '/public/modules/test/img.png', alt: '', caption: 'Caption' }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('missing alt'))).toBe(true);
  });

  it('rejects figure without caption', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{ type: 'figure', src: '/public/modules/test/img.png', alt: 'Alt', caption: '' }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('missing caption'))).toBe(true);
  });

  it('rejects credit without tool', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{
        type: 'figure',
        src: '/public/modules/test/img.png',
        alt: 'Alt',
        caption: 'Caption',
        credit: { version: '1.0', url: 'http://example.com' },
      }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('missing tool'))).toBe(true);
  });

  it('rejects credit tool not in ATTRIBUTIONS', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{
        type: 'figure',
        src: '/public/modules/test/img.png',
        alt: 'Alt',
        caption: 'Caption',
        credit: { tool: 'UnknownTool', version: '1.0', url: 'http://example.com' },
      }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('not found in ATTRIBUTIONS'))).toBe(true);
  });

  it('rejects unknown term reference', () => {
    const invalid = { ...createMinimalModule(), sections: [{ type: 'p', text: 'Text with {{term:unknown}}' }] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('unknown term'))).toBe(true);
  });

  it('rejects unknown skill reference', () => {
    const invalid = { ...createMinimalModule(), prepares: { skills: ['unknown'], lessons: [] } };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('unknown skill'))).toBe(true);
  });

  it('rejects unknown lesson reference', () => {
    const invalid = { ...createMinimalModule(), prepares: { skills: [], lessons: ['unknown'] } };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('unknown lesson'))).toBe(true);
  });

  it('rejects module with malformed structure (never throws)', () => {
    const invalid = { quiz: 'x', sections: [null], takeaways: 5 };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some(e => e.includes('quiz must be an array'))).toBe(true);
    expect(errors.some(e => e.includes('takeaways must be an array'))).toBe(true);
    expect(errors.some(e => e.includes('Section 0 is not a valid object'))).toBe(true);
  });

  it('rejects quiz with null option (never throws)', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        {
          ...createQuestion('q1', 'recall'),
          options: [null, { id: 'b', text: 'B', note: 'N' }],
        },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('option 0 is not a valid object'))).toBe(true);
  });

  it('rejects missing estimatedMinutes', () => {
    const invalid = { ...createMinimalModule() };
    delete invalid.estimatedMinutes;
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('Missing estimatedMinutes'))).toBe(true);
  });

  it('rejects non-finite estimatedMinutes', () => {
    const invalid = { ...createMinimalModule(), estimatedMinutes: NaN };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('must be a finite number'))).toBe(true);
  });

  it('rejects empty sections', () => {
    const invalid = { ...createMinimalModule(), sections: [] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('sections must be non-empty'))).toBe(true);
  });

  it('rejects correctIndex that is not an integer', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        { ...createQuestion('q1', 'recall'), correctIndex: 1.5 },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('correctIndex must be an integer'))).toBe(true);
  });

  it('rejects h/p/callout without non-empty text', () => {
    const invalid = { ...createMinimalModule(), sections: [{ type: 'h', text: '' }] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('needs non-empty text'))).toBe(true);
  });

  it('rejects list with non-string items', () => {
    const invalid = { ...createMinimalModule(), sections: [{ type: 'list', items: ['valid', null, ''] }] };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('item 1 must be a non-empty string'))).toBe(true);
    expect(errors.some(e => e.includes('item 2 must be a non-empty string'))).toBe(true);
  });

  it('rejects evidence type text without text', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        {
          ...createQuestion('q1', 'reading'),
          evidence: { type: 'text', text: '' },
        },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('evidence type \'text\' needs non-empty text'))).toBe(true);
  });

  it('rejects evidence figure with invalid src', () => {
    const invalid = {
      ...createMinimalModule(),
      quiz: [
        {
          ...createQuestion('q1', 'reading'),
          evidence: { type: 'figure', src: 'http://example.com/img.png', alt: 'Alt', caption: 'Caption' },
        },
        createQuestion('q2', 'reading'),
        createQuestion('q3', 'recall'),
      ],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('src must start with /public/modules/'))).toBe(true);
  });

  it('rejects credit.url that is not http(s)', () => {
    const invalid = {
      ...createMinimalModule(),
      sections: [{
        type: 'figure',
        src: '/public/modules/test/img.png',
        alt: 'Alt',
        caption: 'Caption',
        credit: { tool: 'TestTool', version: '1.0', url: 'ftp://example.com' },
      }],
    };
    const errors = validateModule(invalid, baseCtx);
    expect(errors.some(e => e.includes('credit.url must be http or https'))).toBe(true);
  });

  it('attribution lookup ignores header row', () => {
    const ctx = {
      ...baseCtx,
      attributionsText: '| Tool | Version |\n|------|--------|\n| Grafana | 10.0 |',
    };
    const invalid = {
      ...createMinimalModule(),
      sections: [{
        type: 'figure',
        src: '/public/modules/test/img.png',
        alt: 'Alt',
        caption: 'Caption',
        credit: { tool: 'Tool', version: '1.0', url: 'http://example.com' },
      }],
    };
    const errors = validateModule(invalid, ctx);
    expect(errors.some(e => e.includes('not found in ATTRIBUTIONS'))).toBe(true);
  });

  it('attribution lookup checks only first column', () => {
    const ctx = {
      ...baseCtx,
      attributionsText: '| Tool | Version |\n|------|--------|\n| Grafana | 10.0 |',
    };
    const invalid = {
      ...createMinimalModule(),
      sections: [{
        type: 'figure',
        src: '/public/modules/test/img.png',
        alt: 'Alt',
        caption: 'Caption',
        credit: { tool: '10.0', version: '1.0', url: 'http://example.com' },
      }],
    };
    const errors = validateModule(invalid, ctx);
    expect(errors.some(e => e.includes('not found in ATTRIBUTIONS'))).toBe(true);
  });

  it('P1.quiz.option.text must not contain term references', () => {
    const badModule = {
      id: 'm0-test',
      title: 'Test Module',
      summary: 'Summary',
      estimatedMinutes: 5,
      goal: 'By the end you will be able to understand',
      sections: [{ type: 'p', text: 'Content' }],
      takeaways: ['Point 1', 'Point 2'],
      prepares: { skills: [], lessons: [] },
      quiz: [{
        id: 'q1',
        tier: 'recall',
        prompt: 'Question?',
        options: [
          { id: 'a', text: 'Learn about {{term:nat}} here', note: 'Wrong' },
          { id: 'b', text: 'Correct answer', note: 'Right' }
        ],
        correctIndex: 1
      }]
    };
    
    const errors = validateModule(badModule, baseCtx);
    const termError = errors.find(e => e.includes('option') && e.includes('term'));
    expect(termError).toBeTruthy();
    expect(termError).toContain('option');
    expect(termError).toContain('term');
  });
});

// ─── Helper Functions ─────────────────────────────────────────────────────────

function createMinimalModule() {
  return {
    id: 'test-module',
    title: 'Test',
    summary: 'Test module.',
    estimatedMinutes: 5,
    goal: 'By the end you will be able to test.',
    prepares: { skills: [], lessons: [] },
    sections: [{ type: 'p', text: 'Text' }],
    takeaways: ['Takeaway 1', 'Takeaway 2'],
    quiz: [
      createQuestion('q1', 'recall'),
      createQuestion('q2', 'reading'),
      createQuestion('q3', 'synthesis'),
    ],
  };
}

function createQuestion(id, tier) {
  return {
    id,
    tier,
    prompt: `Question ${id}`,
    options: [
      { id: 'a', text: 'Option A', note: 'Note A' },
      { id: 'b', text: 'Option B', note: 'Note B' },
    ],
    correctIndex: 0,
  };
}
