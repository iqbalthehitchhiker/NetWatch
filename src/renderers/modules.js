/**
 * src/renderers/modules.js
 * DOM renderer for module content blocks.
 * Uses createElement and textContent only, never innerHTML.
 */

/**
 * Render a content block to a DOM element.
 * @param {Object} block - content block from module sections
 * @param {Object} ctx - context { glossary }
 * @returns {HTMLElement|null}
 */
export function renderBlock(block, ctx) {
  switch (block.type) {
    case 'h':
      return renderHeading(block);
    case 'p':
      return renderParagraph(block, ctx);
    case 'list':
      return renderList(block);
    case 'callout':
      return renderCallout(block);
    case 'figure':
      return renderFigure(block);
    default:
      return null;
  }
}

// ─── Heading ──────────────────────────────────────────────────────────────────

function renderHeading(block) {
  const level = block.level === 3 ? 'h3' : 'h2';
  const el = document.createElement(level);
  el.textContent = block.text;
  return el;
}

// ─── Paragraph ────────────────────────────────────────────────────────────────

function renderParagraph(block, ctx) {
  const p = document.createElement('p');
  
  // Replace {{term:id}} with links to glossary entries
  const pattern = /\{\{term:(\w+)\}\}/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  
  while ((match = pattern.exec(block.text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: block.text.slice(lastIndex, match.index) });
    }
    
    // Add the term link or plain text if unknown
    const termId = match[1];
    const glossary = ctx.glossary || {};
    if (glossary[termId]) {
      parts.push({ 
        type: 'link', 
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
  if (lastIndex < block.text.length) {
    parts.push({ type: 'text', value: block.text.slice(lastIndex) });
  }
  
  // Build DOM from parts
  for (const part of parts) {
    if (part.type === 'text') {
      const textNode = document.createTextNode(part.value);
      p.appendChild(textNode);
    } else if (part.type === 'link') {
      const a = document.createElement('a');
      a.textContent = part.term;
      a.setAttribute('href', `#module:${part.moduleId}`);
      p.appendChild(a);
    }
  }
  
  return p;
}

// ─── List ─────────────────────────────────────────────────────────────────────

function renderList(block) {
  const list = document.createElement(block.ordered ? 'ol' : 'ul');
  
  for (const item of block.items) {
    const li = document.createElement('li');
    li.textContent = item;
    list.appendChild(li);
  }
  
  return list;
}

// ─── Callout ──────────────────────────────────────────────────────────────────

function renderCallout(block) {
  const div = document.createElement('div');
  div.classList.add('callout');
  div.textContent = block.text;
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
    credit.textContent = `${block.credit.tool} ${block.credit.version}`;
    caption.appendChild(credit);
  }
  
  figure.appendChild(caption);
  
  return figure;
}
