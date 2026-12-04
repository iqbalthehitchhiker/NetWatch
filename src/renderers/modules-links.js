/**
 * src/renderers/modules-links.js
 * Renders module preparation links for skill and lesson cards.
 */

/**
 * renderModuleLinks — Render a list of module links.
 * @param {Array} mods - array of modules
 * @param {Object} options - { returnTo, label }
 * @returns {HTMLElement|null} - div.card-modules or null if empty
 */
export function renderModuleLinks(mods, options) {
  if (!mods || mods.length === 0) return null;
  
  const { returnTo, label } = options;
  
  const container = document.createElement('div');
  container.classList.add('card-modules');
  
  const labelEl = document.createElement('span');
  labelEl.classList.add('card-modules-label');
  labelEl.textContent = label;
  container.appendChild(labelEl);
  
  for (const mod of mods) {
    const button = document.createElement('button');
    button.setAttribute('type', 'button');
    button.classList.add('module-link');
    button.setAttribute('data-module-id', mod.id);
    button.setAttribute('data-return', returnTo);
    button.textContent = mod.title;
    container.appendChild(button);
  }
  
  return container;
}
