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
  
  if (typeof module !== 'object' || Array.isArray(module)) {
    errors.push('Module must be an object');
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
  
  if (module.estimatedMinutes === undefined) {
    errors.push('Missing estimatedMinutes');
  } else if (!Number.isFinite(module.estimatedMinutes)) {
    errors.push('estimatedMinutes must be a finite number');
  } else if (module.estimatedMinutes < 3 || module.estimatedMinutes > 10) {
    errors.push(`estimatedMinutes must be 3-10, got ${module.estimatedMinutes}`);
  }
  
  // ── Takeaways ──────────────────────────────────────────────────────────────
  
  if (module.takeaways) {
    if (!Array.isArray(module.takeaways)) {
      errors.push('takeaways must be an array');
    } else {
      if (module.takeaways.length < 2 || module.takeaways.length > 5) {
        errors.push(`Must have 2-5 takeaways, got ${module.takeaways.length}`);
      }
      
      // Check for terms in takeaways
      for (let i = 0; i < module.takeaways.length; i++) {
        const takeaway = module.takeaways[i];
        checkTermReferences(takeaway, termIds, errors, `takeaway[${i}]`);
      }
    }
  }
  
  // ── Quiz ───────────────────────────────────────────────────────────────────
  
  if (module.quiz) {
    if (!Array.isArray(module.quiz)) {
      errors.push('quiz must be an array');
    } else {
      if (module.quiz.length < 3 || module.quiz.length > 5) {
        errors.push(`Quiz must have 3-5 questions, got ${module.quiz.length}`);
      }
      
      const hasAdvanced = module.quiz.some(q => q && (q.tier === 'reading' || q.tier === 'synthesis'));
      if (!hasAdvanced && module.quiz.length > 0) {
        errors.push('Quiz must have at least one reading or synthesis question');
      }
      
      const questionIds = new Set();
      for (let i = 0; i < module.quiz.length; i++) {
        const q = module.quiz[i];
        
        if (!q || typeof q !== 'object' || Array.isArray(q)) {
          errors.push(`Question ${i} is not a valid object`);
          continue;
        }
        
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
        
        // Check evidence
        if (q.evidence) {
          if (q.evidence.type === 'text') {
            if (!q.evidence.text || q.evidence.text.trim().length === 0) {
              errors.push(`Question ${q.id || i} evidence type 'text' needs non-empty text`);
            } else {
              checkTermReferences(q.evidence.text, termIds, errors, `question ${q.id || i} evidence`);
            }
          } else if (q.evidence.type === 'figure') {
            checkFigure(q.evidence, `Question ${q.id || i} evidence`, errors, fileExists, fileSize, attributionsText);
          }
        }
        
        if (!q.options || !Array.isArray(q.options)) {
          errors.push(`Question ${q.id || i} options must be an array`);
          continue;
        }
        
        if (q.options.length < 2) {
          errors.push(`Question ${q.id || i} must have at least 2 options`);
          continue;
        }
        
        const optionIds = new Set();
        for (let j = 0; j < q.options.length; j++) {
          const opt = q.options[j];
          
          if (!opt || typeof opt !== 'object' || Array.isArray(opt)) {
            errors.push(`Question ${q.id || i} option ${j} is not a valid object`);
            continue;
          }
          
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
            // Option text must not contain term references (invalid HTML: button in button)
            if (/\{\{term:[\w-]+\}\}/.test(opt.text)) {
              errors.push(`Question ${q.id || i} option ${opt.id || j} text must not contain term references`);
            }
          }
          
          if (!opt.note || opt.note.trim().length === 0) {
            errors.push(`Question ${q.id || i} option ${opt.id || j} has empty note`);
          } else {
            checkTermReferences(opt.note, termIds, errors, `question ${q.id || i} option ${opt.id || j} note`);
          }
        }
        
        if (!Number.isInteger(q.correctIndex)) {
          errors.push(`Question ${q.id || i} correctIndex must be an integer`);
        } else if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
          errors.push(`Question ${q.id || i} correctIndex ${q.correctIndex} out of range (0-${q.options.length - 1})`);
        }
      }
    }
  }
  
  // ── Sections ───────────────────────────────────────────────────────────────
  
  if (module.sections) {
    if (!Array.isArray(module.sections)) {
      errors.push('sections must be an array');
    } else if (module.sections.length === 0) {
      errors.push('sections must be non-empty');
    } else {
      for (let i = 0; i < module.sections.length; i++) {
        const section = module.sections[i];
        
        if (!section || typeof section !== 'object' || Array.isArray(section)) {
          errors.push(`Section ${i} is not a valid object`);
          continue;
        }
        
        if (!['h', 'p', 'list', 'callout', 'figure'].includes(section.type)) {
          errors.push(`Section ${i} has invalid type: ${section.type}`);
        }
        
        if (section.type === 'h' || section.type === 'p' || section.type === 'callout') {
          if (!section.text || section.text.trim().length === 0) {
            errors.push(`Section ${i} (${section.type}) needs non-empty text`);
          } else {
            checkTermReferences(section.text, termIds, errors, `section ${i} (${section.type})`);
          }
        }
        
        if (section.type === 'list') {
          if (!section.items || !Array.isArray(section.items)) {
            errors.push(`Section ${i} (list) must have items array`);
          } else {
            for (let j = 0; j < section.items.length; j++) {
              const item = section.items[j];
              if (typeof item !== 'string' || item.trim().length === 0) {
                errors.push(`Section ${i} (list) item ${j} must be a non-empty string`);
              } else {
                checkTermReferences(item, termIds, errors, `section ${i} list item ${j}`);
              }
            }
          }
        }
        
        if (section.type === 'figure') {
          checkFigure(section, `Section ${i}`, errors, fileExists, fileSize, attributionsText);
        }
      }
    }
  }
  
  // ── Prepares references ────────────────────────────────────────────────────
  
  if (module.prepares) {
    if (module.prepares.skills) {
      if (!Array.isArray(module.prepares.skills)) {
        errors.push('prepares.skills must be an array');
      } else {
        for (const skillId of module.prepares.skills) {
          if (!skillIds.includes(skillId)) {
            errors.push(`prepares.skills references unknown skill: ${skillId}`);
          }
        }
      }
    }
    
    if (module.prepares.lessons) {
      if (!Array.isArray(module.prepares.lessons)) {
        errors.push('prepares.lessons must be an array');
      } else {
        for (const lessonId of module.prepares.lessons) {
          if (!lessonIds.includes(lessonId)) {
            errors.push(`prepares.lessons references unknown lesson: ${lessonId}`);
          }
        }
      }
    }
  }
  
  return errors;
}

function checkFigure(fig, context, errors, fileExists, fileSize, attributionsText) {
  if (!fig.src) {
    errors.push(`${context} (figure) missing src`);
  } else if (!fig.src.startsWith('/public/modules/')) {
    errors.push(`${context} (figure) src must start with /public/modules/, got ${fig.src}`);
  } else {
    const path = fig.src.replace(/^\/public\//, 'public/');
    if (!fileExists(path)) {
      errors.push(`${context} (figure) file does not exist: ${fig.src}`);
    } else {
      const size = fileSize(path);
      if (size > 300 * 1024) {
        errors.push(`${context} (figure) file too large: ${Math.round(size / 1024)} KB (max 300 KB)`);
      }
    }
  }
  
  if (!fig.alt || fig.alt.trim().length === 0) {
    errors.push(`${context} (figure) missing alt text`);
  }
  
  if (!fig.caption || fig.caption.trim().length === 0) {
    errors.push(`${context} (figure) missing caption`);
  }
  
  if (fig.credit) {
    if (!fig.credit.tool) {
      errors.push(`${context} (figure) credit missing tool`);
    }
    if (!fig.credit.version) {
      errors.push(`${context} (figure) credit missing version`);
    }
    if (!fig.credit.url) {
      errors.push(`${context} (figure) credit missing url`);
    } else if (!/^https?:\/\//.test(fig.credit.url)) {
      errors.push(`${context} (figure) credit.url must be http or https`);
    }
    
    if (fig.credit.tool) {
      if (!checkAttributions(fig.credit.tool, attributionsText)) {
        errors.push(`${context} (figure) tool "${fig.credit.tool}" not found in ATTRIBUTIONS.md`);
      }
    }
  }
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
  let isFirstRow = true;
  
  for (const line of lines) {
    if (!line.startsWith('|')) continue;
    if (line.includes('---')) continue; // Skip separator
    
    // Skip header row (first table row)
    if (isFirstRow) {
      isFirstRow = false;
      continue;
    }
    
    // Parse cells - check ONLY the first column
    const cells = line.split('|').map(c => c.trim()).filter(c => c.length > 0);
    if (cells.length > 0) {
      const firstColumn = cells[0];
      if (firstColumn.toLowerCase() === toolName.toLowerCase()) {
        return true;
      }
    }
  }
  
  return false;
}
