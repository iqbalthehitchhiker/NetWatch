/**
 * src/renderers/modules.js
 * DOM renderer for module content blocks.
 * Uses createElement and textContent only, never innerHTML.
 */

/**
 * Render a content block to a DOM element.
 * @param {Object} block - content block from module sections
 * @param {Object} ctx - context { glossary, onOpenModule }
 * @returns {HTMLElement|null}
 */
export function renderBlock(block, ctx) {
  if (!block || typeof block !== 'object' || Array.isArray(block)) {
    return null;
  }
  
  const safeCtx = ctx || {};
  
  switch (block.type) {
    case 'h':
      return renderHeading(block, safeCtx);
    case 'p':
      return renderParagraph(block, safeCtx);
    case 'list':
      return renderList(block, safeCtx);
    case 'callout':
      return renderCallout(block, safeCtx);
    case 'figure':
      return renderFigure(block);
    default:
      return null;
  }
}

// ─── Shared inline renderer ───────────────────────────────────────────────────

/**
 * Render inline text with term references as buttons.
 * @param {string} text - text with {{term:id}} placeholders
 * @param {Object} ctx - context { glossary, onOpenModule }
 * @returns {DocumentFragment}
 */
export function renderInline(text, ctx) {
  const fragment = document.createDocumentFragment();
  
  if (!text) {
    return fragment;
  }
  
  const pattern = /\{\{term:([\w-]+)\}\}/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  
  while ((match = pattern.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    
    // Add the term link or plain text if unknown
    const termId = match[1];
    const glossary = ctx.glossary || {};
    if (glossary[termId]) {
      parts.push({ 
        type: 'button', 
        termId, 
        term: glossary[termId].term,
        moduleId: glossary[termId].moduleId 
      });
    } else {
      parts.push({ type: 'text', value: match[0] });
    }
    
    lastIndex = pattern.lastIndex;
  }
  
  // Add remaining text
  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  
  // Build DOM from parts
  for (const part of parts) {
    if (part.type === 'text') {
      const textNode = document.createTextNode(part.value);
      fragment.appendChild(textNode);
    } else if (part.type === 'button') {
      const btn = document.createElement('button');
      btn.setAttribute('type', 'button');
      btn.setAttribute('data-term-id', part.termId);
      btn.classList.add('term-link');
      btn.textContent = part.term;
      
      if (ctx.onOpenModule) {
        btn.addEventListener('click', () => {
          ctx.onOpenModule(part.moduleId);
        });
      }
      
      fragment.appendChild(btn);
    }
  }
  
  return fragment;
}

// ─── Heading ──────────────────────────────────────────────────────────────────

function renderHeading(block, ctx) {
  if (!block.text || block.text.trim().length === 0) {
    return null;
  }
  
  const level = block.level === 3 ? 'h3' : 'h2';
  const el = document.createElement(level);
  el.appendChild(renderInline(block.text, ctx));
  return el;
}

// ─── Paragraph ────────────────────────────────────────────────────────────────

function renderParagraph(block, ctx) {
  if (!block.text || block.text.trim().length === 0) {
    return null;
  }
  
  const p = document.createElement('p');
  p.appendChild(renderInline(block.text, ctx));
  return p;
}

// ─── List ─────────────────────────────────────────────────────────────────────

function renderList(block, ctx) {
  if (!block.items || !Array.isArray(block.items)) {
    return null;
  }
  
  const list = document.createElement(block.ordered ? 'ol' : 'ul');
  
  for (const item of block.items) {
    const li = document.createElement('li');
    li.appendChild(renderInline(item, ctx));
    list.appendChild(li);
  }
  
  return list;
}

// ─── Callout ──────────────────────────────────────────────────────────────────

function renderCallout(block, ctx) {
  if (!block.text || block.text.trim().length === 0) {
    return null;
  }
  
  const div = document.createElement('div');
  div.classList.add('callout');
  
  const label = document.createElement('span');
  label.classList.add('callout-label');
  label.textContent = 'Note';
  div.appendChild(label);
  
  div.appendChild(document.createTextNode(' '));
  div.appendChild(renderInline(block.text, ctx));
  
  return div;
}

// ─── Figure ───────────────────────────────────────────────────────────────────

function renderFigure(block) {
  const figure = document.createElement('figure');
  
  const img = document.createElement('img');
  img.setAttribute('src', block.src);
  img.setAttribute('alt', block.alt);
  
  // On error, show alt text and caption
  img.addEventListener('error', () => {
    img.style.display = 'none';
    const fallback = document.createElement('div');
    fallback.classList.add('figure-error');
    fallback.textContent = block.alt;
    figure.insertBefore(fallback, figure.firstChild);
  });
  
  figure.appendChild(img);
  
  const caption = document.createElement('figcaption');
  caption.textContent = block.caption;
  
  // Add credit line for third-party figures
  if (block.credit) {
    const credit = document.createElement('div');
    credit.classList.add('figure-credit');
    
    const toolVersion = document.createTextNode(`${block.credit.tool} ${block.credit.version}`);
    credit.appendChild(toolVersion);
    
    // Add link only if URL is http(s)
    if (block.credit.url && /^https?:\/\//.test(block.credit.url)) {
      credit.appendChild(document.createTextNode(' '));
      
      const link = document.createElement('a');
      link.setAttribute('href', block.credit.url);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('aria-label', `Source for ${block.credit.tool}`);
      link.textContent = 'Source';
      credit.appendChild(link);
    }
    
    caption.appendChild(credit);
  }
  
  figure.appendChild(caption);
  
  return figure;
}
