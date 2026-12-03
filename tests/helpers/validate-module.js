/**
 * tests/helpers/validate-module.js
 * 
 * Module validator for content schema enforcement.
 * Returns array of error messages (empty = valid).
 */

/**
 * Validate a module against the schema.
 * @param {Object} module - module object to validate
 * @param {Object} ctx - context { skillIds, lessonIds, termIds, attributionsText, fileExists, fileSize }
 * @returns {string[]} array of error messages (empty if valid)
 */
export function validateModule(module, ctx) {
  const errors = [];
  
  if (!module) {
    errors.push('Module is null or undefined');
    return errors;
  }
  
  const { skillIds = [], lessonIds = [], termIds = [], attributionsText = '', fileExists = () => false, fileSize = () => 0 } = ctx;
  
  // ── Basic fields ───────────────────────────────────────────────────────────
  
  if (!module.id) errors.push('Missing id');
  if (!module.title) errors.push('Missing title');
  if (!module.summary) errors.push('Missing summary');
  if (!module.goal) errors.push('Missing goal');
  if (!module.sections) errors.push('Missing sections');
  if (!module.takeaways) errors.push('Missing takeaways');
  if (!module.quiz) errors.push('Missing quiz');
  
  // ── Goal format ────────────────────────────────────────────────────────────
  
  if (module.goal && !module.goal.startsWith('By the end you will be able to')) {
    errors.push(`Goal must start with "By the end you will be able to"`);
  }
  
  // ── Estimated minutes ──────────────────────────────────────────────────────
  
  if (module.estimatedMinutes !== undefined) {
    if (module.estimatedMinutes < 3 || module.estimatedMinutes > 10) {
      errors.push(`estimatedMinutes must be 3-10, got ${module.estimatedMinutes}`);
    }
  }
  
  // ── Takeaways ──────────────────────────────────────────────────────────────
  
  if (module.takeaways) {
    if (module.takeaways.length < 2 || module.takeaways.length > 5) {
      errors.push(`Must have 2-5 takeaways, got ${module.takeaways.length}`);
    }
    
    // Check for terms in takeaways
    for (let i = 0; i < module.takeaways.length; i++) {
      const takeaway = module.takeaways[i];
      checkTermReferences(takeaway, termIds, errors, `takeaway[${i}]`);
    }
  }
  
  // ── Quiz ───────────────────────────────────────────────────────────────────
  
  if (module.quiz) {
    if (module.quiz.length < 3 || module.quiz.length > 5) {
      errors.push(`Quiz must have 3-5 questions, got ${module.quiz.length}`);
    }
    
    const hasAdvanced = module.quiz.some(q => q.tier === 'reading' || q.tier === 'synthesis');
    if (!hasAdvanced && module.quiz.length > 0) {
      errors.push('Quiz must have at least one reading or synthesis question');
    }
    
    const questionIds = new Set();
    for (let i = 0; i < module.quiz.length; i++) {
      const q = module.quiz[i];
      
      if (!q.id) {
        errors.push(`Question ${i} missing id`);
      } else if (questionIds.has(q.id)) {
        errors.push(`Duplicate question id: ${q.id}`);
      } else {
        questionIds.add(q.id);
      }
      
      if (!q.tier || !['recall', 'reading', 'synthesis'].includes(q.tier)) {
        errors.push(`Question ${q.id || i} has invalid tier: ${q.tier}`);
      }
      
      if (!q.prompt || q.prompt.trim().length === 0) {
        errors.push(`Question ${q.id || i} has empty prompt`);
      } else {
        checkTermReferences(q.prompt, termIds, errors, `question ${q.id || i} prompt`);
      }
      
      if (!q.options || q.options.length < 2) {
        errors.push(`Question ${q.id || i} must have at least 2 options`);
        continue;
      }
      
      const optionIds = new Set();
      for (let j = 0; j < q.options.length; j++) {
        const opt = q.options[j];
        
        if (!opt.id) {
          errors.push(`Question ${q.id || i} option ${j} missing id`);
        } else if (optionIds.has(opt.id)) {
          errors.push(`Question ${q.id || i} duplicate option id: ${opt.id}`);
        } else {
          optionIds.add(opt.id);
        }
        
        if (!opt.text || opt.text.trim().length === 0) {
          errors.push(`Question ${q.id || i} option ${opt.id || j} has empty text`);
        } else {
          checkTermReferences(opt.text, termIds, errors, `question ${q.id || i} option ${opt.id || j} text`);
        }
        
        if (!opt.note || opt.note.trim().length === 0) {
          errors.push(`Question ${q.id || i} option ${opt.id || j} has empty note`);
        } else {
          checkTermReferences(opt.note, termIds, errors, `question ${q.id || i} option ${opt.id || j} note`);
        }
      }
      
      if (typeof q.correctIndex !== 'number') {
        errors.push(`Question ${q.id || i} correctIndex must be a number`);
      } else if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
        errors.push(`Question ${q.id || i} correctIndex ${q.correctIndex} out of range (0-${q.options.length - 1})`);
      }
    }
  }
  
  // ── Sections ───────────────────────────────────────────────────────────────
  
  if (module.sections) {
    for (let i = 0; i < module.sections.length; i++) {
      const section = module.sections[i];
      
      if (!['h', 'p', 'list', 'callout', 'figure'].includes(section.type)) {
        errors.push(`Section ${i} has invalid type: ${section.type}`);
      }
      
      if (section.type === 'h' || section.type === 'p' || section.type === 'callout') {
        if (section.text) {
          checkTermReferences(section.text, termIds, errors, `section ${i} (${section.type})`);
        }
      }
      
      if (section.type === 'list') {
        if (!section.items || !Array.isArray(section.items)) {
          errors.push(`Section ${i} (list) must have items array`);
        } else {
          for (let j = 0; j < section.items.length; j++) {
            checkTermReferences(section.items[j], termIds, errors, `section ${i} list item ${j}`);
          }
        }
      }
      
      if (section.type === 'figure') {
        if (!section.src) {
          errors.push(`Section ${i} (figure) missing src`);
        } else if (!section.src.startsWith('/public/modules/')) {
          errors.push(`Section ${i} (figure) src must start with /public/modules/, got ${section.src}`);
        } else {
          const path = section.src.replace(/^\/public\//, 'public/');
          if (!fileExists(path)) {
            errors.push(`Section ${i} (figure) file does not exist: ${section.src}`);
          } else {
            const size = fileSize(path);
            if (size > 300 * 1024) {
              errors.push(`Section ${i} (figure) file too large: ${Math.round(size / 1024)} KB (max 300 KB)`);
            }
          }
        }
        
        if (!section.alt || section.alt.trim().length === 0) {
          errors.push(`Section ${i} (figure) missing alt text`);
        }
        
        if (!section.caption || section.caption.trim().length === 0) {
          errors.push(`Section ${i} (figure) missing caption`);
        }
        
        if (section.credit) {
          if (!section.credit.tool) {
            errors.push(`Section ${i} (figure) credit missing tool`);
          }
          if (!section.credit.version) {
            errors.push(`Section ${i} (figure) credit missing version`);
          }
          if (!section.credit.url) {
            errors.push(`Section ${i} (figure) credit missing url`);
          }
          
          if (section.credit.tool) {
            if (!checkAttributions(section.credit.tool, attributionsText)) {
              errors.push(`Section ${i} (figure) tool "${section.credit.tool}" not found in ATTRIBUTIONS.md`);
            }
          }
        }
      }
    }
  }
  
  // ── Prepares references ────────────────────────────────────────────────────
  
  if (module.prepares) {
    if (module.prepares.skills) {
      for (const skillId of module.prepares.skills) {
        if (!skillIds.includes(skillId)) {
          errors.push(`prepares.skills references unknown skill: ${skillId}`);
        }
      }
    }
    
    if (module.prepares.lessons) {
      for (const lessonId of module.prepares.lessons) {
        if (!lessonIds.includes(lessonId)) {
          errors.push(`prepares.lessons references unknown lesson: ${lessonId}`);
        }
      }
    }
  }
  
  return errors;
}

function checkTermReferences(text, termIds, errors, context) {
  if (!text || typeof text !== 'string') return;
  
  const pattern = /\{\{term:([\w-]+)\}\}/g;
  let match;
  
  while ((match = pattern.exec(text)) !== null) {
    const termId = match[1];
    if (!termIds.includes(termId)) {
      errors.push(`${context}: unknown term reference {{term:${termId}}}`);
    }
  }
}

function checkAttributions(toolName, attributionsText) {
  if (!attributionsText) return false;
  
  const lines = attributionsText.split('\n');
  for (const line of lines) {
    // Skip header and separator rows
    if (!line.startsWith('|') || line.includes('---')) continue;
    
    // Parse cells
    const cells = line.split('|').map(c => c.trim()).filter(c => c.length > 0);
    
    // Check if any cell matches tool name (case-insensitive exact match)
    for (const cell of cells) {
      if (cell.toLowerCase() === toolName.toLowerCase()) {
        return true;
      }
    }
  }
  
  return false;
}
