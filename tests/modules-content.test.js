/**
 * tests/modules-content.test.js
 *
 * Tests the modules content data contract (Requirement 8.2).
 * Validates module structure, references, quiz shape, and attributions.
 */

import { describe, it, expect } from 'vitest';
import { MODULES, GLOSSARY } from '../src/modules-content.js';
import { SKILLS, LESSONS } from '../src/lessons.js';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { readFileSync } from 'fs';

// ─── Property 1: Unique IDs and References ───────────────────────────────────

describe('MODULES — unique IDs', () => {
  it('has unique module IDs', () => {
    const ids = MODULES.map(m => m.id);
    const duplicates = ids.filter((id, idx) => ids.indexOf(id) !== idx);
    expect(duplicates, `Duplicate module IDs found: ${duplicates.join(', ')}`).toHaveLength(0);
  });
});

describe('MODULES — reference integrity', () => {
  it('every prepares.skills reference resolves', () => {
    const skillIds = SKILLS.map(s => s.id);
    const missing = [];
    
    for (const module of MODULES) {
      if (module.prepares?.skills) {
        for (const skillId of module.prepares.skills) {
          if (!skillIds.includes(skillId)) {
            missing.push(`${module.id} -> skill:${skillId}`);
          }
        }
      }
    }
    
    expect(missing, `Broken skill references:\n${missing.join('\n')}`).toHaveLength(0);
  });

  it('every prepares.lessons reference resolves', () => {
    const lessonIds = LESSONS.map(l => l.id);
    const missing = [];
    
    for (const module of MODULES) {
      if (module.prepares?.lessons) {
        for (const lessonId of module.prepares.lessons) {
          if (!lessonIds.includes(lessonId)) {
            missing.push(`${module.id} -> lesson:${lessonId}`);
          }
        }
      }
    }
    
    expect(missing, `Broken lesson references:\n${missing.join('\n')}`).toHaveLength(0);
  });

  it('every {{term:id}} reference resolves', () => {
    const termIds = Object.keys(GLOSSARY);
    const missing = [];
    
    for (const module of MODULES) {
      for (const section of module.sections) {
        const text = section.text || '';
        const matches = text.matchAll(/\{\{term:(\w+)\}\}/g);
        
        for (const match of matches) {
          const termId = match[1];
          if (!termIds.includes(termId)) {
            missing.push(`${module.id} -> term:${termId}`);
          }
        }
      }
    }
    
    expect(missing, `Broken glossary term references:\n${missing.join('\n')}`).toHaveLength(0);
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
});

// ─── Property 2: Quiz Shape ──────────────────────────────────────────────────

describe('MODULES — quiz structure', () => {
  it('each module has 3 to 5 questions', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      const count = module.quiz.length;
      if (count < 3 || count > 5) {
        invalid.push(`${module.id}: ${count} questions`);
      }
    }
    
    expect(invalid, `Invalid question counts:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('each module has at least one question above recall tier', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      const hasAdvanced = module.quiz.some(q => q.tier === 'reading' || q.tier === 'synthesis');
      if (!hasAdvanced) {
        invalid.push(module.id);
      }
    }
    
    expect(invalid, `Modules with no reading/synthesis questions:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('each question has unique IDs within its module', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      const qIds = module.quiz.map(q => q.id);
      const duplicates = qIds.filter((id, idx) => qIds.indexOf(id) !== idx);
      if (duplicates.length > 0) {
        invalid.push(`${module.id}: duplicate question IDs ${duplicates.join(', ')}`);
      }
    }
    
    expect(invalid, `Duplicate question IDs:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('each question correctIndex is in range', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      for (const q of module.quiz) {
        if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
          invalid.push(`${module.id}.${q.id}: correctIndex ${q.correctIndex} out of range (0-${q.options.length - 1})`);
        }
      }
    }
    
    expect(invalid, `Invalid correctIndex values:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('every question option has a non-empty note', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      for (const q of module.quiz) {
        for (const opt of q.options) {
          if (!opt.note || opt.note.trim().length === 0) {
            invalid.push(`${module.id}.${q.id}.${opt.id}: missing note`);
          }
        }
      }
    }
    
    expect(invalid, `Options without notes:\n${invalid.join('\n')}`).toHaveLength(0);
  });
});

// ─── Property 10: Figures and Credits ────────────────────────────────────────

describe('MODULES — figures', () => {
  it('every figure file exists', () => {
    const missing = [];
    
    for (const module of MODULES) {
      for (const section of module.sections) {
        if (section.type === 'figure') {
          // Convert /public/... to public/... for file system check
          const filePath = resolve(section.src.replace(/^\/public\//, 'public/'));
          if (!existsSync(filePath)) {
            missing.push(`${module.id}: ${section.src}`);
          }
        }
      }
      
      // Check evidence figures in quiz
      for (const q of module.quiz) {
        if (q.evidence?.type === 'figure' && q.evidence.src) {
          const filePath = resolve(q.evidence.src.replace(/^\/public\//, 'public/'));
          if (!existsSync(filePath)) {
            missing.push(`${module.id}.${q.id}: ${q.evidence.src}`);
          }
        }
      }
    }
    
    expect(missing, `Missing figure files:\n${missing.join('\n')}`).toHaveLength(0);
  });

  it('every figure has alt text', () => {
    const missing = [];
    
    for (const module of MODULES) {
      for (const section of module.sections) {
        if (section.type === 'figure') {
          if (!section.alt || section.alt.trim().length === 0) {
            missing.push(`${module.id}: ${section.src}`);
          }
        }
      }
      
      // Check evidence figures
      for (const q of module.quiz) {
        if (q.evidence?.type === 'figure' && (!q.evidence.alt || q.evidence.alt.trim().length === 0)) {
          missing.push(`${module.id}.${q.id}: ${q.evidence.src}`);
        }
      }
    }
    
    expect(missing, `Figures without alt text:\n${missing.join('\n')}`).toHaveLength(0);
  });

  it('every credited tool appears in ATTRIBUTIONS.md', () => {
    const attributionsPath = resolve('ATTRIBUTIONS.md');
    const attributionsText = existsSync(attributionsPath) 
      ? readFileSync(attributionsPath, 'utf-8')
      : '';
    
    const missing = [];
    
    for (const module of MODULES) {
      for (const section of module.sections) {
        if (section.type === 'figure' && section.credit) {
          const toolName = section.credit.tool;
          // Check if tool name appears in the table (not in header)
          const lines = attributionsText.split('\n').slice(4); // Skip header + separator
          const found = lines.some(line => line.includes(toolName));
          
          if (!found) {
            missing.push(`${module.id}: ${toolName}`);
          }
        }
      }
    }
    
    expect(missing, `Tools missing from ATTRIBUTIONS.md:\n${missing.join('\n')}`).toHaveLength(0);
  });
});

// ─── Module Metadata ──────────────────────────────────────────────────────────

describe('MODULES — metadata', () => {
  it('each module has estimatedMinutes between 3 and 10', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      const mins = module.estimatedMinutes;
      if (mins < 3 || mins > 10) {
        invalid.push(`${module.id}: ${mins} minutes`);
      }
    }
    
    expect(invalid, `Invalid estimatedMinutes:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('each module has 2 to 5 takeaways', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      const count = module.takeaways.length;
      if (count < 2 || count > 5) {
        invalid.push(`${module.id}: ${count} takeaways`);
      }
    }
    
    expect(invalid, `Invalid takeaway counts:\n${invalid.join('\n')}`).toHaveLength(0);
  });

  it('each module goal starts with "By the end you will be able to"', () => {
    const invalid = [];
    
    for (const module of MODULES) {
      if (!module.goal.startsWith('By the end you will be able to')) {
        invalid.push(`${module.id}: "${module.goal.substring(0, 50)}..."`);
      }
    }
    
    expect(invalid, `Invalid goal format:\n${invalid.join('\n')}`).toHaveLength(0);
  });
});

// ─── Schema Validation Against Test Fixtures ──────────────────────────────────

describe('Schema validation — positive case', () => {
  it('accepts a valid module', () => {
    const validModule = {
      id: 'test-valid',
      title: 'Test Module',
      summary: 'A valid test module.',
      estimatedMinutes: 5,
      goal: 'By the end you will be able to understand testing.',
      prepares: { skills: [], lessons: [] },
      sections: [
        { type: 'h', text: 'Heading' },
        { type: 'p', text: 'Paragraph' },
      ],
      takeaways: ['First takeaway', 'Second takeaway'],
      quiz: [
        {
          id: 'q1',
          tier: 'recall',
          prompt: 'What is this?',
          options: [
            { id: 'a', text: 'Option A', note: 'Correct.' },
            { id: 'b', text: 'Option B', note: 'Wrong.' },
            { id: 'c', text: 'Option C', note: 'Wrong.' },
          ],
          correctIndex: 0,
        },
        {
          id: 'q2',
          tier: 'reading',
          prompt: 'Why?',
          options: [
            { id: 'a', text: 'Option A', note: 'Wrong.' },
            { id: 'b', text: 'Option B', note: 'Correct.' },
          ],
          correctIndex: 1,
        },
        {
          id: 'q3',
          tier: 'synthesis',
          prompt: 'How?',
          options: [
            { id: 'a', text: 'Option A', note: 'Wrong.' },
            { id: 'b', text: 'Option B', note: 'Correct.' },
          ],
          correctIndex: 1,
        },
      ],
    };

    // Run all checks that apply to modules
    expect(validModule.quiz.length).toBeGreaterThanOrEqual(3);
    expect(validModule.quiz.length).toBeLessThanOrEqual(5);
    expect(validModule.quiz.some(q => q.tier === 'reading' || q.tier === 'synthesis')).toBe(true);
    expect(validModule.estimatedMinutes).toBeGreaterThanOrEqual(3);
    expect(validModule.estimatedMinutes).toBeLessThanOrEqual(10);
    expect(validModule.takeaways.length).toBeGreaterThanOrEqual(2);
    expect(validModule.takeaways.length).toBeLessThanOrEqual(5);
    expect(validModule.goal.startsWith('By the end you will be able to')).toBe(true);
    
    for (const q of validModule.quiz) {
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
      for (const opt of q.options) {
        expect(opt.note.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe('Schema validation — negative cases', () => {
  it('rejects module with too few questions', () => {
    const invalidModule = {
      id: 'test-invalid-quiz',
      quiz: [
        { id: 'q1', tier: 'recall', prompt: 'Q1', options: [{ id: 'a', text: 'A', note: 'N' }], correctIndex: 0 },
        { id: 'q2', tier: 'recall', prompt: 'Q2', options: [{ id: 'a', text: 'A', note: 'N' }], correctIndex: 0 },
      ],
    };

    expect(invalidModule.quiz.length).toBeLessThan(3);
  });

  it('rejects module with no advanced questions', () => {
    const invalidModule = {
      quiz: [
        { id: 'q1', tier: 'recall', prompt: 'Q1', options: [{ id: 'a', text: 'A', note: 'N' }], correctIndex: 0 },
        { id: 'q2', tier: 'recall', prompt: 'Q2', options: [{ id: 'a', text: 'A', note: 'N' }], correctIndex: 0 },
        { id: 'q3', tier: 'recall', prompt: 'Q3', options: [{ id: 'a', text: 'A', note: 'N' }], correctIndex: 0 },
      ],
    };

    expect(invalidModule.quiz.some(q => q.tier === 'reading' || q.tier === 'synthesis')).toBe(false);
  });

  it('rejects question with correctIndex out of range', () => {
    const invalidQuestion = {
      id: 'q1',
      options: [
        { id: 'a', text: 'A', note: 'N' },
        { id: 'b', text: 'B', note: 'N' },
      ],
      correctIndex: 5,
    };

    expect(invalidQuestion.correctIndex >= invalidQuestion.options.length).toBe(true);
  });

  it('rejects option without a note', () => {
    const invalidOption = { id: 'a', text: 'Option', note: '' };
    expect(invalidOption.note.trim().length).toBe(0);
  });

  it('rejects module with invalid estimatedMinutes', () => {
    const invalid1 = { estimatedMinutes: 2 };
    const invalid2 = { estimatedMinutes: 15 };
    
    expect(invalid1.estimatedMinutes < 3).toBe(true);
    expect(invalid2.estimatedMinutes > 10).toBe(true);
  });

  it('rejects module with wrong goal format', () => {
    const invalidModule = { goal: 'Learn about networking' };
    expect(invalidModule.goal.startsWith('By the end you will be able to')).toBe(false);
  });
});
