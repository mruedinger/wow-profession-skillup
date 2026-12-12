// @ts-check
// Recipe search box: a combobox over the bundled recipe data.
// It knows nothing about the calculator; app.js wires it up through onSelect.
import { buildIndex, search } from './search.js';

/** @typedef {import('./search.js').Recipe} Recipe */
/** @typedef {import('./search.js').IndexedRecipe} IndexedRecipe */

/**
 * @typedef {object} MaterialData
 * @property {Map<number, string>} names  Item ID → name.
 * @property {Map<number, import('./materials.js').Source>} sources  Item ID → how it's crafted.
 */

const DATA_URL = 'data/recipes.json';

/**
 * Loads and checks the recipe file. Throws if it's missing or malformed.
 * @returns {Promise<{ build: string, recipes: Recipe[], materials: MaterialData | null }>}
 */
async function loadRecipes() {
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`${DATA_URL}: HTTP ${res.status}`);
  const data = await res.json();
  const ok = Array.isArray(data?.recipes) && data.recipes.length > 0 && data.recipes.every(
    /** @param {any} r */
    (r) => typeof r.name === 'string' && typeof r.profession === 'string'
      && Number.isInteger(r.yellow) && Number.isInteger(r.gray) && r.yellow >= 1 && r.gray >= r.yellow
      && (r.orange === undefined || (Number.isInteger(r.orange) && r.orange >= 1 && r.orange <= r.yellow)),
  );
  if (!ok) throw new Error(`${DATA_URL}: unexpected format`);
  return { build: String(data.build ?? ''), recipes: data.recipes, materials: readMaterials(data) };
}

/**
 * Item names and crafted reagents, or null if they're missing or malformed: search still works without them.
 * @param {any} data
 * @returns {MaterialData | null}
 */
function readMaterials(data) {
  try {
    const reagents = new Map(data.recipes.map((/** @type {Recipe} */ r) => [r.id, r.reagents]));
    return {
      names: new Map(Object.entries(data.items).map(([id, name]) => [Number(id), String(name)])),
      sources: new Map(Object.entries(data.crafted).map(([id, c]) => {
        const list = reagents.get(c.recipe);
        if (!Array.isArray(list) || !(c.makes >= 1)) throw new Error(`Item ${id}: bad crafting data`);
        return [Number(id), { makes: c.makes, reagents: list }];
      })),
    };
  } catch (err) {
    console.error(err);
    return null;
  }
}

/**
 * @param {object} opts
 * @param {(recipe: Recipe) => void} opts.onSelect  Called when the user picks a recipe.
 * @param {() => void} opts.onDeselect  Called when a selection is dropped.
 * @param {(materials: MaterialData | null) => void} opts.onLoad  Called once the data is in and any saved recipe is selected.
 * @param {number | null} opts.savedId  Recipe to show as selected on load, if any.
 * @param {(recipe: Recipe) => boolean} opts.stillMatches  Whether a restored recipe still matches the levels on screen.
 */
export function initPicker({ onSelect, onDeselect, onLoad, savedId, stillMatches }) {
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const input = /** @type {HTMLInputElement} */ ($('search'));
  const list = $('search-results');
  const tag = $('search-tag');
  const clearBtn = /** @type {HTMLButtonElement} */ ($('search-clear'));
  const note = $('search-note'); // Only used for errors.

  /** @type {IndexedRecipe[]} */
  let index = [];
  /** @type {IndexedRecipe[]} */
  let shown = [];
  let active = -1;
  /** @type {Recipe | null} */
  let selected = null;

  function close() {
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    shown = [];
    active = -1;
  }

  /** @param {number} i */
  function setActive(i) {
    const items = list.querySelectorAll('[role="option"]');
    items[active]?.setAttribute('aria-selected', 'false');
    active = i;
    const item = items[active];
    if (item) {
      item.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  /** @param {Recipe | null} recipe */
  function showSelected(recipe) {
    const dropped = selected !== null && recipe === null;
    selected = recipe;
    tag.textContent = recipe ? recipe.profession : '';
    tag.hidden = !recipe;
    clearBtn.hidden = !recipe && input.value === '';
    input.classList.toggle('has-tag', !!recipe);
    if (dropped) onDeselect();
  }

  /** @param {IndexedRecipe} recipe */
  function choose(recipe) {
    input.value = recipe.name;
    showSelected(recipe);
    close();
    input.blur(); // Drops the phone keyboard so the table is in view.
    onSelect(recipe);
  }

  function update() {
    const { results, total } = search(index, input.value);
    shown = results;
    active = -1;
    input.removeAttribute('aria-activedescendant');
    if (input.value.trim() === '') { close(); return; }

    const items = results.map((r, i) => {
      const li = document.createElement('li');
      li.id = `recipe-${i}`;
      li.className = 'result';
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      const name = document.createElement('span');
      name.className = 'result-name';
      name.textContent = r.name;
      const prof = document.createElement('span');
      prof.className = 'result-prof';
      prof.textContent = r.profession;
      const levels = document.createElement('span');
      levels.className = 'result-levels';
      /** @type {[string, number][]} */
      const bands = [['yellow', r.yellow], ['gray', r.gray]];
      if (r.orange !== undefined) bands.unshift(['orange', r.orange]);
      for (const [band, level] of bands) {
        const b = document.createElement('b');
        b.className = `lv-${band}`;
        b.textContent = String(level);
        b.title = band;
        levels.append(b);
      }
      levels.setAttribute('aria-label', bands.map(([band, level]) => `${band} ${level}`).join(', '));
      li.append(name, levels, prof);
      // pointerdown + preventDefault keeps focus in the input, so blur doesn't close the list first.
      li.addEventListener('pointerdown', (e) => e.preventDefault());
      li.addEventListener('click', () => choose(r));
      return li;
    });
    if (total === 0) {
      const li = document.createElement('li');
      li.className = 'result-more';
      li.textContent = 'No matching recipes.';
      items.push(li);
    } else if (total > results.length) {
      const li = document.createElement('li');
      li.className = 'result-more';
      li.textContent = `Showing ${results.length} of ${total}. Keep typing to narrow it down.`;
      items.push(li);
    }
    list.replaceChildren(...items);
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  }

  input.addEventListener('input', () => {
    if (selected) showSelected(null);
    clearBtn.hidden = input.value === '';
    update();
  });
  input.addEventListener('focus', () => {
    if (!selected && input.value.trim() !== '') update();
  });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (list.hidden) { update(); return; }
      e.preventDefault();
      if (shown.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + shown.length) % shown.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const pick = shown[active] ?? (shown.length === 1 ? shown[0] : null);
      if (pick) choose(pick);
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      close();
    }
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    showSelected(null);
    close();
    input.focus();
  });

  input.disabled = true;
  loadRecipes().then(({ build, recipes, materials }) => {
    index = buildIndex(recipes);
    input.disabled = false;
    input.placeholder = 'Search recipes, e.g. iron bar';
    $('data-build').textContent = build ? ` (build ${build})` : '';
    const saved = savedId === null ? undefined : index.find((r) => r.id === savedId);
    if (saved && stillMatches(saved)) {
      input.value = saved.name;
      showSelected(saved);
    }
    onLoad(materials);
  }).catch((err) => {
    console.error(err);
    input.placeholder = 'Recipe search unavailable';
    note.textContent = "Couldn't load recipe data. You can still enter levels by hand.";
    note.classList.add('status-error');
  });

  return {
    /** The recipe currently shown as selected, if any. */
    get selected() { return selected; },
    /** Drops the selection, e.g. when levels are edited by hand. */
    clear() {
      if (!selected) return;
      input.value = '';
      showSelected(null);
      clearBtn.hidden = true;
    },
  };
}
